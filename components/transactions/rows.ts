// Row helpers shared by every Transactions tier (TransactionsView and
// MobileTransactions), kept apart so the two components do not import each other.

import { fmtAnchor, fmtDate } from '@/lib/format';
import { typeLabel } from '@/lib/transactions/type';
import type { SerializedTx } from './TransactionsView';

export function rowLabelFor(tx: SerializedTx): string {
  const isOptimistic = tx.id.startsWith('optimistic-');
  const review = tx.needsReview ? ', needs review' : '';
  return `${isOptimistic ? 'Saving ' : 'Edit '}transaction: ${fmtDate(tx.date)}, ${tx.description}, ${tx.category.name}, ${typeLabel(tx.type)} ${fmtAnchor(Math.abs(tx.amount), tx.currency)}${review}`;
}

/** Whether a row passes the "Review" filter: only rows still under review when it is on. */
export function matchesReviewFilter(tx: Pick<SerializedTx, 'needsReview'>, reviewOnly: boolean): boolean {
  return !reviewOnly || tx.needsReview === true;
}
