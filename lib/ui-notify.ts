import { titleForPath } from '@/components/shell/nav';
import { newNoticeId } from '@/lib/bell/list';
import type { NewNotice, Notice } from '@/lib/bell/types';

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
}

function keep(kind: 'DONE' | 'ERROR', title: string, extra?: Extra) {
  bell?.push({
    id: newNoticeId(), kind, title, detail: extra?.detail ?? null,
    place: extra?.place ?? titleForPath(window.location.pathname),
    amount: null, category: null,
  });
}

/**
 * These show a toast and stay in the bell for 90 days, in the database. So never put a
 * credential, a webhook, a transaction's note or a program's raw output in one.
 */
export const notify = {
  success(title: string, extra?: Extra) {
    keep('DONE', title, extra);
  },
  error(title: string, extra?: Extra) {
    keep('ERROR', title, extra);
  },
  added({ title, detail, amount, category }: Pick<NewNotice, 'title' | 'detail' | 'amount' | 'category'>) {
    bell?.push({ id: newNoticeId(), kind: 'ADDED', title, detail, place: null, amount, category });
  },
  /** Offer to file a merchant under a category from now on. Rules are in small letters, so the name gets its capital here. */
  ask(merchant: string, category: NonNullable<Notice['category']>) {
    bell?.push({ id: newNoticeId(), kind: 'QUESTION', title: merchant.charAt(0).toUpperCase() + merchant.slice(1), detail: 'From now on', place: null, amount: null, category });
  },
};
