'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Toast } from '@base-ui/react/toast';
import { BellToasts } from '@/components/bell/BellToast';
import { add, addOlder, mark, putBack, remove, removeAll, removeRead, replace, saved, startList, sync, toMark, type BellList } from '@/lib/bell/list';
import { noticeTitle, toastTime } from '@/lib/bell/text';
import { FRESH_LIMIT, type BellData, type NewNotice } from '@/lib/bell/types';
import { todayIso } from '@/lib/format';
import { settle } from '@/lib/settle';
import { registerBell } from '@/lib/ui-notify';
import { answerQuestion, deleteNotice, deleteReadNotices, markNotices, olderNotices, saveNotice } from '@/server-actions/bell';

interface NotificationsValue {
  list: BellList;
  /** Payments due in the next `SOON_DAYS` days: a live line, never saved. */
  dueCount: number;
  hasNew: boolean;
  /** The panel closed: what it showed is read, but for what was marked as new in it. */
  markShown: () => void;
  setRead: (ids: string[], read: boolean) => void;
  /** Gone at once, and back if the server could not be reached. */
  deleteOne: (id: string) => void;
  /** These two wait for the server. Null when it worked, or what went wrong. */
  deleteRead: () => Promise<string | null>;
  showOlder: () => Promise<string | null>;
  /** No toast shows while the panel is open. Returns what to call once it has closed. */
  panelOpened: () => () => void;
  /** Null when it worked, or what went wrong. */
  answer: (id: string, remember: boolean, from: 'toast' | 'panel') => Promise<string | null>;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

// The line about payments due comes back as new on a new day, or when the number changes.
const DUE_SEEN_KEY = 'pb-renewals-dismissed';

/**
 * Holds what the bell shows. Every change is made here first and sent after. A write that
 * fails says nothing: a message about a message that was not saved would only repeat itself.
 */
export function NotificationsProvider({ bell, dueCount, children }: {
  bell: BellData;
  dueCount: number;
  children: ReactNode;
}) {
  const [list, setList] = useState(() => startList(bell));
  const [loaded, setLoaded] = useState(bell);
  if (loaded !== bell) {
    setLoaded(bell);
    setList(sync(list, bell));
  }

  const [dueSeen, setDueSeen] = useState(false);
  const dueToken = `${todayIso()}:${dueCount}`;
  useEffect(() => {
    try {
      setDueSeen(localStorage.getItem(DUE_SEEN_KEY) === dueToken);
    } catch {
      // No localStorage (private mode): new again after a reload.
    }
  }, [dueToken]);

  const latest = useRef(list);
  useEffect(() => { latest.current = list; }, [list]);

  const setRead = useCallback((some: string[], read: boolean) => {
    const ids = toMark(latest.current, some, read);
    setList((current) => mark(current, ids, read));
    for (let from = 0; from < ids.length; from += FRESH_LIMIT) {
      const part = ids.slice(from, from + FRESH_LIMIT);
      markNotices(part, read).then(() => setList((current) => saved(current, part))).catch(() => {});
    }
  }, []);

  // Marked as new by hand since the panel opened.
  const keptNew = useRef(new Set<string>());
  const setReadByHand = useCallback((ids: string[], read: boolean) => {
    for (const id of ids) {
      if (read) keptNew.current.delete(id);
      else keptNew.current.add(id);
    }
    setRead(ids, read);
  }, [setRead]);

  const deleteOne = useCallback((id: string) => {
    const gone = latest.current.items.find((item) => item.id === id);
    if (!gone) return;
    setList((current) => remove(current, id));
    deleteNotice(id).catch(() => setList((current) => putBack(current, gone)));
  }, []);

  const deleteRead = useCallback(async () => {
    const result = await settle(deleteReadNotices().then(() => ({})));
    if ('error' in result) return result.error;
    setList(removeRead);
    return null;
  }, []);

  const showOlder = useCallback(async () => {
    const before = latest.current.olderFrom;
    if (!before) return null;
    const result = await settle(olderNotices(before));
    if ('error' in result) return result.error;
    setList((current) => addOlder(current, result));
    return null;
  }, []);

  const [toasts] = useState(() => Toast.createToastManager<NewNotice>());
  const showing = useRef(new Map<string, NewNotice>());
  // Base UI says that a toast closed, but not why: its time may have run out.
  const byOwner = useRef(false);
  const closing = useCallback(() => {
    byOwner.current = true;
    setTimeout(() => { byOwner.current = false; }, 0);
  }, []);
  const panelOpen = useRef(false);

  // The newest message covers the one before it. A question waits behind it, unless it is asked again.
  const show = useCallback((notice: NewNotice) => {
    if (panelOpen.current) return;
    for (const { id, kind, title } of [...showing.current.values()]) {
      if (kind !== 'QUESTION' || (notice.kind === 'QUESTION' && title === notice.title)) toasts.close(id);
    }
    showing.current.set(notice.id, notice);
    toasts.add({
      id: notice.id,
      // The two lines again as plain text, for a screen reader.
      title: noticeTitle(notice),
      description: notice.detail,
      priority: notice.kind === 'ERROR' ? 'high' : 'low',
      timeout: toastTime(notice.kind),
      data: notice,
      onClose: () => {
        showing.current.delete(notice.id);
        if (byOwner.current) setRead([notice.id], true);
      },
    });
  }, [toasts, setRead]);

  const panelOpened = useCallback(() => {
    panelOpen.current = true;
    keptNew.current.clear();
    toasts.close();
    return () => { panelOpen.current = false; };
  }, [toasts]);

  const answer = useCallback(async (id: string, remember: boolean, from: 'toast' | 'panel') => {
    if (from === 'toast' && !remember) toasts.close(id);
    const result = await settle(answerQuestion(id, remember, from));
    if ('error' in result) return result.error;
    const { notice } = result;
    setList((current) => (notice ? replace(current, notice) : remove(current, id)));
    if (notice && showing.current.has(id)) {
      showing.current.set(id, notice);
      toasts.update(id, { title: notice.title, description: notice.detail, timeout: toastTime(notice.kind), data: notice });
      // A tap leaves the clock stopped, because a finger never moves off the toast.
      if (window.matchMedia('(hover: none)').matches) setTimeout(() => toasts.close(id), toastTime(notice.kind));
    }
    return null;
  }, [toasts]);

  const push = useCallback((notice: NewNotice) => {
    setList((current) => add(current, notice, new Date().toISOString()));
    show(notice);
    saveNotice(notice)
      .then((result) => { if ('ok' in result) setList((current) => saved(current, [notice.id])); })
      .catch(() => {});
  }, [show]);

  useEffect(() => {
    registerBell({ push, clear: () => setList(removeAll) });
    return () => registerBell(null);
  }, [push]);

  const markShown = useCallback(() => {
    setRead(latest.current.items.map((item) => item.id).filter((id) => !keptNew.current.has(id)), true);
    setDueSeen(true);
    try {
      localStorage.setItem(DUE_SEEN_KEY, dueToken);
    } catch {
      // As above.
    }
  }, [setRead, dueToken]);

  const hasNew = list.items.some((item) => !item.read) || (dueCount > 0 && !dueSeen);

  const value = useMemo<NotificationsValue>(
    () => ({ list, dueCount, hasNew, markShown, setRead: setReadByHand, deleteOne, deleteRead, showOlder, panelOpened, answer }),
    [list, dueCount, hasNew, markShown, setReadByHand, deleteOne, deleteRead, showOlder, panelOpened, answer],
  );

  return (
    <NotificationsContext.Provider value={value}>
      <Toast.Provider toastManager={toasts} limit={1}>
        {children}
        <BellToasts closing={closing} />
      </Toast.Provider>
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationsProvider');
  return ctx;
}
