// What the Recurring page shows, worked out from the rules. Pure, so it is tested without a page.

import { SOON_DAYS } from './countdown'
import { addCycles, monthlyEquivalent, parseDateOnly } from './dates'
import { occurrencesWithin, summariseRenewalHorizon } from './renewals'
import type { SerialisedRule } from './view-model'

export type RecurringFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'SAVINGS'

export type OverviewRule = SerialisedRule & {
  /** What one charge is worth in the main currency. Null without a rate: never count it as zero. */
  value: number | null
  /** Below zero when it is late. */
  daysAway: number
}

export type RuleGroup = {
  id: 'subscriptions' | 'savings'
  title: string
  rules: OverviewRule[]
  monthly: number
  /** Some of it is converted. */
  foreign: boolean
  withoutFx: number
}

export type Share = { name: 'Net' | 'Expenses' | 'Savings'; amount: number; blocks: number; lit: number }
export type RuleCategory = { id: string; name: string; color: string }
export type Ring = { fill: number; value: string; unit: string; soon: boolean }

const DAY = 86_400_000
const BLOCKS = 40
const LIT: Record<RecurringFilter, [net: number, expenses: number, savings: number]> = {
  ALL: [1, 0.5, 0.2],
  INCOME: [1, 1, 1],
  EXPENSE: [0.16, 1, 0.16],
  SAVINGS: [0.16, 0.16, 1],
}

export const daysBetween = (from: string, to: string) =>
  Math.round((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / DAY)

export function toOverviewRule(rule: SerialisedRule, anchor: string, today: string): OverviewRule {
  return {
    ...rule,
    // `anchorEquivalent` is null both without a rate and in the main currency.
    value: rule.currency === anchor ? Math.abs(rule.amount) : rule.anchorEquivalent,
    daysAway: daysBetween(today, rule.nextDue),
  }
}

export const isPlan = (rule: SerialisedRule) => rule.installmentTotal !== null

/** What a rule comes to in a month. Nothing without a rate: count those with `withoutRate`. */
const aMonth = (rule: OverviewRule) => (rule.value === null ? 0 : monthlyEquivalent(rule.value, rule))
const perMonth = (rules: OverviewRule[]) => rules.reduce((sum, r) => sum + aMonth(r), 0)
const withoutRate = (rules: OverviewRule[]) => rules.filter((r) => r.value === null).length

/** Shares of 40, in whole blocks. The largest remainders get what rounding down left over. */
function shareBlocks(amounts: number[]): number[] {
  const whole = amounts.reduce((a, b) => a + b, 0)
  if (whole <= 0) return amounts.map(() => 0)
  const exact = amounts.map((a) => (a / whole) * BLOCKS)
  const blocks = exact.map(Math.floor)
  const order = exact.map((e, i) => ({ i, rest: e - blocks[i] })).sort((a, b) => b.rest - a.rest)
  const spare = BLOCKS - blocks.reduce((a, b) => a + b, 0)
  for (const { i } of order.slice(0, spare)) blocks[i]++
  return blocks
}

export function recurringOverview(rules: SerialisedRule[], { filter, subscriptionsId, anchor, today }: {
  filter: RecurringFilter
  subscriptionsId: string | null
  anchor: string
  today: string
}) {
  const all = rules
    .map((r) => toOverviewRule(r, anchor, today))
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue) || b.amount - a.amount || a.name.localeCompare(b.name))
  const monthly = (kind: string) => perMonth(all.filter((r) => r.kind === kind))
  const income = monthly('INCOME')
  const expenses = monthly('EXPENSE')
  const savings = monthly('SAVINGS')
  const net = income - expenses - savings

  const blocks = shareBlocks([Math.max(0, net), expenses, savings])
  const shares: Share[] = ([['Net', net], ['Expenses', expenses], ['Savings', savings]] as const)
    .map(([name, amount], i) => ({ name, amount, blocks: blocks[i], lit: LIT[filter][i] }))

  const shown = filter === 'ALL' ? all : all.filter((r) => r.kind === filter)
  const lead = shown.length > 0 ? shown[0] : null
  const plans = shown.filter(isPlan)
  const subscriptions = shown.filter((r) => r.kind === 'EXPENSE' && !isPlan(r) && r.categoryId === subscriptionsId)
  const put = shown.filter((r) => r.kind === 'SAVINGS')
  const groups: RuleGroup[] = ([['subscriptions', 'Subscriptions', subscriptions], ['savings', 'Savings', put]] as const)
    .filter(([, , list]) => list.length > 0)
    .map(([id, title, list]) => ({
      id, title, rules: list, monthly: perMonth(list), foreign: list.some((r) => r.currency !== anchor), withoutFx: withoutRate(list),
    }))

  const grouped = new Set([...plans, ...subscriptions, ...put])
  const singles = shown.filter((r) => r !== lead && !grouped.has(r))

  return {
    income, expenses, savings, net, shares, shown, lead, groups, plans, singles,
    incomeRules: all.filter((r) => r.kind === 'INCOME').length,
    withoutFx: withoutRate(shown),
    asking: subscriptionsId === null ? categoriesInUse(shown.filter((r) => r.kind === 'EXPENSE' && !isPlan(r))) : null,
  }
}

export type RecurringOverview = ReturnType<typeof recurringOverview>

/** The rules' categories, most used first. Null when there are none to pick from. */
function categoriesInUse(rules: OverviewRule[]): RuleCategory[] | null {
  const uses = new Map<string, { category: RuleCategory; count: number }>()
  for (const { category } of rules) {
    const entry = uses.get(category.id) ?? { category, count: 0 }
    entry.count++
    uses.set(category.id, entry)
  }
  if (uses.size === 0) return null
  return [...uses.values()].sort((a, b) => b.count - a.count || a.category.name.localeCompare(b.category.name)).map((u) => u.category)
}

/** Late rules are left out of what is coming, as in `getUpcomingRenewals`, so both pages agree. */
const coming = (rules: OverviewRule[]) => rules.filter((r) => r.daysAway >= 0)

/** Today and the `horizon` days after it, each with the rules that charge on it. */
export function comingDays(rules: OverviewRule[], today: string, horizon: number) {
  const first = parseDateOnly(today).getTime()
  const days = Array.from({ length: horizon + 1 }, (_, i) => ({
    date: new Date(first + i * DAY).toISOString().slice(0, 10),
    rules: [] as OverviewRule[],
  }))
  for (const rule of coming(rules)) {
    for (const date of occurrencesWithin(rule, rule.daysAway, horizon)) days[(date.getTime() - first) / DAY].rules.push(rule)
  }
  return days
}

/** What the coming days come to. The Dashboard's total is the same sum. */
export function comingSummary(rules: OverviewRule[], horizon: number) {
  const { items, total, unconvertibleOccurrences } = summariseRenewalHorizon(
    coming(rules).map((rule) => ({ rule, daysAway: rule.daysAway, hufEquivalent: rule.value })),
    horizon,
  )
  return { total, count: items.reduce((n, item) => n + item.occurrences, 0), withoutFx: unconvertibleOccurrences }
}

export function dueText(daysAway: number): string {
  if (daysAway < 0) return `${-daysAway} ${daysAway === -1 ? 'day' : 'days'} late`
  if (daysAway === 0) return 'today'
  return daysAway === 1 ? 'tomorrow' : `in ${daysAway} days`
}

/** A ring that fills as the day comes closer, with the days left in it. */
export function dueRing(rule: OverviewRule): Ring {
  const { daysAway } = rule
  const due = parseDateOnly(rule.nextDue)
  const cycle = (due.getTime() - addCycles(rule, due, -1).getTime()) / DAY
  return {
    fill: Math.min(1, Math.max(0.02, 1 - daysAway / cycle)),
    value: daysAway < 0 ? 'Late' : daysAway === 0 ? 'Today' : String(daysAway),
    unit: daysAway <= 0 ? '' : daysAway === 1 ? 'day' : 'days',
    soon: daysAway <= SOON_DAYS,
  }
}

/** The ring beside a rule in a list: payments made for a plan, days left for any other. */
export function ringOf(rule: OverviewRule): Ring {
  if (rule.installmentTotal === null) return dueRing(rule)
  const paid = rule.installmentPaid ?? 0
  return { fill: paid / rule.installmentTotal, value: `${paid}/${rule.installmentTotal}`, unit: 'paid', soon: rule.daysAway <= SOON_DAYS }
}
