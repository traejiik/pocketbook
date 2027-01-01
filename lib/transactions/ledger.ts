import { monthName } from '@/lib/dashboard/months'
import type { TxType, TxTypeFilter } from './type'

// What the top of the Transactions page says about the rows on screen. Every figure
// there, the trend line included, comes from the one filtered list, so none of them
// can disagree with the ledger below.

const TYPE_NAMES: Record<TxTypeFilter, string> = { all: '', INCOME: 'Income', EXPENSE: 'Expenses', SAVINGS: 'Savings' }

/** The name over the figure, after the filters in use: "Groceries · To review · “spar”". */
export function ledgerHeading({ category, type, reviewing, query }: {
  category: string | null
  type: TxTypeFilter
  reviewing: boolean
  query: string
}): { label: string; trend: string } {
  const topic = category ?? TYPE_NAMES[type]
  const q = query.trim()
  const label = [topic, reviewing && 'To review', q && `“${q}”`].filter(Boolean).join(' · ')
  return { label: label || 'Net', trend: `${topic || 'Net'} Trend` }
}

/** "December", or "December 2025" when it is not this year's. */
export function monthTitle(monthKey: string, today: string): string {
  const name = monthName(monthKey)
  const year = monthKey.slice(0, 4)
  return year === today.slice(0, 4) ? name : `${name} ${year}`
}

/**
 * The month's rows with one just saved, before the server has answered. A row dated in
 * another month leaves the page. An edited row keeps the rate it is locked to, as the
 * save does, unless its currency changes.
 */
export function withSavedRow<T extends { id: string; date: string; amount: number; currency: string; amountAnchor?: number | null }>(
  rows: T[],
  saved: T,
  monthKey: string,
): T[] {
  const old = rows.find((r) => r.id === saved.id)
  const locked = old?.amountAnchor != null && old.currency === saved.currency && old.amount !== 0
    ? { amountAnchor: old.amountAnchor * Math.abs(saved.amount / old.amount) }
    : {}
  return [{ ...saved, ...locked }, ...rows.filter((r) => r.id !== saved.id)]
    .filter((r) => r.date.startsWith(monthKey))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
}

/** To the cent, and never −0: sums of decimals leave a tail that would show as a sign. */
const settle = (v: number) => Math.round(v * 100) / 100 + 0

/**
 * The sum of the rows, and how many were left out for want of a rate. With `savings`
 * (only savings on screen) money put aside counts up and a withdrawal counts down.
 */
export function ledgerTotal<T>(rows: T[], value: (t: T) => number | null, savings: boolean): { total: number; missing: number } {
  let sum = 0
  let missing = 0
  for (const row of rows) {
    const v = value(row)
    if (v === null) missing += 1
    else sum += v
  }
  return { total: settle(savings ? -sum : sum), missing }
}

const dayOf = (date: string) => Number(date.slice(8, 10))

/**
 * How many days the trend covers, and the days in its month. The current month ends
 * today, or on a later row if there is one: that row is in the total, so a line that
 * stopped today would end somewhere else.
 */
export function trendDays(monthKey: string, today: string, rows: { date: string }[]): { days: number; length: number } {
  const [year, month] = monthKey.split('-').map(Number)
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const thisMonth = today.slice(0, 7)
  if (monthKey < thisMonth) return { days: length, length }
  const last = rows.reduce((day, r) => Math.max(day, dayOf(r.date)), 1)
  return { days: monthKey === thisMonth ? Math.max(last, dayOf(today)) : last, length }
}

/** The total so far on each day of the month. */
export function trendSteps<T extends { date: string }>(
  rows: T[],
  value: (t: T) => number | null,
  savings: boolean,
  days: number,
): number[] {
  const moved = Array<number>(days).fill(0)
  for (const row of rows) moved[dayOf(row.date) - 1] += value(row) ?? 0
  let sum = 0
  return moved.map((m) => {
    sum += savings ? -m : m
    return settle(sum)
  })
}

/** The steps as SVG paths in a 300 by 60 box. Money jumps, so the line does too: flat, then straight up or down. */
export function trendPath(steps: number[], length: number): {
  line: string
  area: string
  zeroY: number
  dotX: number
  dotY: number
} {
  const low = Math.min(0, ...steps)
  const high = Math.max(0, ...steps) || (low === 0 ? 1 : 0)
  const x = (day: number) => +((day / length) * 300).toFixed(1)
  const y = (v: number) => +(4 + ((high - v) / (high - low)) * 52).toFixed(1)
  const zeroY = y(0)
  const dotX = x(steps.length)
  const line = `M0 ${zeroY}${steps.map((v, i) => `H${x(i)}V${y(v)}`).join('')}H${dotX}`
  return { line, area: `${line}V${zeroY}H0Z`, zeroY, dotX, dotY: y(steps.at(-1) ?? 0) }
}

/** What was spent in each category, most first. Rows without a rate are left out. */
export function spendingByCategory<T extends { type: TxType; category: { id: string; name: string; color: string } }>(
  rows: T[],
  value: (t: T) => number | null,
): { id: string; name: string; color: string; value: number }[] {
  const spent = new Map<string, { id: string; name: string; color: string; value: number }>()
  for (const row of rows) {
    const v = row.type === 'EXPENSE' ? value(row) : null
    if (v === null) continue
    const { id, name, color } = row.category
    const entry = spent.get(id) ?? { id, name, color, value: 0 }
    entry.value -= v
    spent.set(id, entry)
  }
  return [...spent.values()].map((c) => ({ ...c, value: settle(c.value) })).sort((a, b) => b.value - a.value)
}
