// Row helpers shared by every Transactions tier (TransactionsView and
// MobileTransactions), kept apart so the two components do not import each other.

import { fmtAnchor, fmtCur, fmtDate } from '@/lib/format';
import { fmtOriginal } from '@/lib/foreign-currencies';
import type { Currency } from '@/lib/fx';
import { typeLabel } from '@/lib/transactions/type';
import type { SerializedTx } from './TransactionsView';

export function rowLabelFor(tx: SerializedTx): string {
  const isOptimistic = tx.id.startsWith('optimistic-');
  const converted = tx.original ? `, converted from ${fmtOriginal(tx.original)}` : '';
  const note = tx.note ? ', has a note' : '';
  const review = tx.needsReview ? ', needs review' : '';
  return `${isOptimistic ? 'Saving ' : 'Edit '}transaction: ${fmtDate(tx.date)}, ${tx.description}, ${tx.category.name}, ${typeLabel(tx.type)} ${fmtAnchor(Math.abs(tx.amount), tx.currency)}${converted}${note}${review}`;
}

/** The unsigned amount a row leads with: what was paid, in the currency it was paid in. */
export function paidAmountText(tx: Pick<SerializedTx, 'amount' | 'currency' | 'original'>): string {
  return tx.original ? fmtOriginal(tx.original) : fmtCur(Math.abs(tx.amount), tx.currency as Currency);
}

/** A row's value in the main currency, or that there is no rate for it: never a zero. */
export function convertedText(value: number | null, anchor: string, prefix = '≈ '): string {
  return value === null ? 'No rate' : `${prefix}${fmtAnchor(Math.abs(value), anchor)}`;
}

/** Whether a row matches the search box: description, category name, note or what a converted row was paid in. An empty query matches all. */
export function matchesSearch(tx: Pick<SerializedTx, 'description' | 'category' | 'note' | 'original'>, query: string): boolean {
  const q = query.toLowerCase();
  return [tx.description, tx.category.name, tx.note ?? '', tx.original ? fmtOriginal(tx.original) : ''].some((text) => text.toLowerCase().includes(q));
}

/** Whether a row passes the "Review" filter: only rows still under review when it is on. */
export function matchesReviewFilter(tx: Pick<SerializedTx, 'needsReview'>, reviewOnly: boolean): boolean {
  return !reviewOnly || tx.needsReview === true;
}
