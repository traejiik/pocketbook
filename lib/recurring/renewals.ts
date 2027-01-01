import { addCycles, cycleIndexOnOrBefore, parseDateOnly, type Cadence } from './dates'

type RenewalItem = {
  rule: Cadence & {
    nextDue: string
    installmentPaid: number | null
    installmentTotal: number | null
  }
  daysAway: number
  hufEquivalent: number | null
}

/**
 * The dates a rule charges from its next due day to `horizon` days from today, within its
 * remaining installments. `daysAway` is 0 or more.
 */
export function occurrencesWithin(rule: RenewalItem['rule'], daysAway: number, horizon: number): Date[] {
  if (daysAway > horizon) return []
  const firstDue = parseDateOnly(rule.nextDue)
  const cutoff = new Date(firstDue)
  cutoff.setUTCDate(cutoff.getUTCDate() + horizon - daysAway)
  const remaining = rule.installmentTotal === null
    ? Infinity
    : Math.max(0, rule.installmentTotal - (rule.installmentPaid ?? 0))
  const count = Math.min(remaining, cycleIndexOnOrBefore(rule, firstDue, cutoff) + 1)
  return Array.from({ length: count }, (_, i) => addCycles(rule, firstDue, i))
}

export function summariseRenewalHorizon<T extends RenewalItem>(renewals: T[], horizon: number) {
  const items: (T & { occurrences: number })[] = []
  let total = 0
  let unconvertibleOccurrences = 0

  for (const item of renewals) {
    const { rule, hufEquivalent } = item
    const occurrences = occurrencesWithin(rule, item.daysAway, horizon).length
    if (occurrences === 0) continue

    items.push({ ...item, occurrences })
    if (hufEquivalent === null) unconvertibleOccurrences += occurrences
    else total += hufEquivalent * occurrences
  }

  return { items, total, unconvertibleOccurrences }
}
