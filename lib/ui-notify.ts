import { toast } from 'sonner';
import type { ReactNode } from 'react';
import { titleForPath } from '@/components/shell/nav';
import { newNoticeId } from '@/lib/bell/list';
import type { NewNotice } from '@/lib/bell/types';

interface BellHandle {
  push: (notice: NewNotice) => void;
  /** Empty the list on screen. */
  clear: () => void;
}

let bell: BellHandle | null = null;

/** NotificationsProvider registers itself here, so a message from anywhere also lands in the bell. */
export function registerBell(handle: BellHandle | null) {
  bell = handle;
}

/** After Clear all data. The rows are gone already, and a list that saves late would keep the last few. */
export const clearBell = () => bell?.clear();

interface Extra {
  /** One small line under the title. */
  detail?: string;
  /** The page it is about, when that is not the one on screen. */
  place?: string;
  /** Replaces the toast's text. The bell keeps the title. */
  display?: ReactNode;
}

function keep(kind: 'DONE' | 'ERROR', title: string, extra?: Extra) {
  bell?.push({
    id: newNoticeId(), kind, title, detail: extra?.detail ?? null,
    place: extra?.place ?? titleForPath(window.location.pathname),
    amount: null, category: null,
  });
}

/**
 * Both show a toast and stay in the bell for 90 days, in the database. So never put a
 * credential, a webhook, a transaction's note or a program's raw output in one.
 */
export const notify = {
  success(title: string, extra?: Extra) {
    toast.success(extra?.display ?? title, { description: extra?.detail });
    keep('DONE', title, extra);
  },
  error(title: string, extra?: Extra) {
    toast.error(title, { description: extra?.detail });
    keep('ERROR', title, extra);
  },
};
