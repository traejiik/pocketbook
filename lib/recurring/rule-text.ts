// How a rule reads on the Recurring page, in its tiles and in its lists.

import { fmtAnchor, fmtCur } from '@/lib/format'
import type { Currency } from '@/lib/fx'
import { typeGlyph, type CategoryKindName } from '@/lib/transactions/type'
import { cadenceLabel } from './cadence'
import { addCycles, parseDateOnly } from './dates'
import { daysBetween, dueText, type OverviewRule } from './overview'
import type { SerialisedRule } from './view-model'

const own = (rule: SerialisedRule) => fmtCur(Math.abs(rule.amount), rule.currency as Currency)

/** In its own currency, with the sign the ledger uses for its kind. */
export const amountText = (rule: SerialisedRule) => typeGlyph(rule.kind as CategoryKindName) + own(rule)

export const amountTone = (rule: SerialisedRule) =>
  rule.kind === 'INCOME' ? 'text-income' : rule.kind === 'SAVINGS' ? 'text-savings' : 'text-expense'

/** What it is worth in the main currency. Null when it is in that one already. */
export function convertedText(rule: OverviewRule, anchor: string): string | null {
  if (rule.currency === anchor) return null
  return rule.value === null ? 'No rate' : `≈ ${fmtAnchor(rule.value, anchor)}`
}

export function rhythmText(rule: SerialisedRule): string {
  const text = cadenceLabel(rule)
  return text[0].toUpperCase() + text.slice(1)
}

export const paidText = (rule: SerialisedRule) =>
  rule.installmentTotal === null ? null : `${rule.installmentPaid ?? 0} of ${rule.installmentTotal} paid`

/** Everything a tile shows, in one line for a screen reader. */
export function ruleLabel(rule: OverviewRule, anchor: string): string {
  const converted = rule.currency === anchor ? null : rule.value === null ? 'no exchange rate' : `about ${fmtAnchor(rule.value, anchor)}`
  return [
    rule.name,
    rule.category.name,
    `${rule.kind.toLowerCase()} ${own(rule)}`,
    converted,
    cadenceLabel(rule),
    dueText(rule.daysAway),
    paidText(rule),
  ].filter(Boolean).join(', ')
}

/** What is left of an installment plan. A last day more than a year away says its year. */
export function planText(rule: OverviewRule, today: string) {
  const total = rule.installmentTotal ?? 0
  const left = Math.max(0, total - (rule.installmentPaid ?? 0))
  if (left === 0) return { left: 'All paid', rest: null }
  const due = parseDateOnly(rule.nextDue)
  const ends = rule.installmentEndsOn ? parseDateOnly(rule.installmentEndsOn) : addCycles(rule, due, left - 1)
  const far = daysBetween(today, ends.toISOString().slice(0, 10)) > 365
  const day = ends.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: far ? 'numeric' : undefined, timeZone: 'UTC' })
  return {
    left: `${left} ${left === 1 ? 'payment' : 'payments'} left`,
    rest: `${fmtCur(Math.abs(rule.amount) * left, rule.currency as Currency)} to go, ends ${day}`,
  }
}
