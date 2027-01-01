import type { AnchorRates, Currency } from '@/lib/fx'
import { signForType, type TxType } from './type'

type AnchorInput = {
  amount: number
  /** Frozen anchor value of a persisted row; absent on optimistic rows, null without a rate. */
  amountAnchor?: number | null
  currency: string
  type: TxType
}

/**
 * A transaction's signed value in the main currency, for the Transactions page's
 * sums and its converted column. Null when it has no rate: the caller leaves the
 * row out and counts it, and never shows a guess or a zero.
 *
 * Persisted rows carry a frozen value; use it so the column never drifts.
 * Optimistic rows fall back to the current rate, which is what they freeze to on
 * save. The sign comes from `type`, like the server aggregations
 * (`SUM(ABS(amount))` per type), so a row stored with the wrong sign cannot turn
 * an expense into income.
 */
export function anchorValue(tx: AnchorInput, rates: AnchorRates): number | null {
  if (tx.amountAnchor != null) return signForType(tx.type) * Math.abs(tx.amountAnchor)
  const rate = rates[tx.currency as Currency]
  return rate === undefined ? null : signForType(tx.type) * Math.abs(tx.amount) * rate
}
