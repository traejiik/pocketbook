'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { add, mark, removeAll, saved, startList, sync, toMark, type BellList } from '@/lib/bell/list';
import { FRESH_LIMIT, type BellData, type NewNotice } from '@/lib/bell/types';
import { todayIso } from '@/lib/format';
import { registerBell } from '@/lib/ui-notify';
import { markNotices, saveNotice } from '@/server-actions/bell';

interface NotificationsValue {
  list: BellList;
  /** Payments due in the next 7 days: a live line, never saved. */
  dueCount: number;
  dueSeen: boolean;
  hasNew: boolean;
  /** Everything on screen has been seen. */
  markShown: () => void;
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

  const push = useCallback((notice: NewNotice) => {
    setList((current) => add(current, notice, new Date().toISOString()));
    saveNotice(notice)
      .then((result) => { if ('ok' in result) setList((current) => saved(current, [notice.id])); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    registerBell({ push, clear: () => setList(removeAll) });
    return () => registerBell(null);
  }, [push]);

  const markShown = useCallback(() => {
    const ids = toMark(list, list.items.map((item) => item.id), true);
    setList((current) => mark(current, ids, true));
    for (let from = 0; from < ids.length; from += FRESH_LIMIT) {
      const some = ids.slice(from, from + FRESH_LIMIT);
      markNotices(some, true).then(() => setList((current) => saved(current, some))).catch(() => {});
    }
    setDueSeen(true);
    try {
      localStorage.setItem(DUE_SEEN_KEY, dueToken);
    } catch {
      // As above.
    }
  }, [list, dueToken]);

  const hasNew = list.items.some((item) => !item.read) || (dueCount > 0 && !dueSeen);

  const value = useMemo<NotificationsValue>(
    () => ({ list, dueCount, dueSeen, hasNew, markShown }),
    [list, dueCount, dueSeen, hasNew, markShown],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationsProvider');
  return ctx;
}
