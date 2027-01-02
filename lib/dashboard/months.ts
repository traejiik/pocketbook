import { fmtAnchor } from '@/lib/format'

/** What the Dashboard knows about one month. Amounts are in the main currency. */
export type DashboardMonth = {
  /** `YYYY-MM`. */
  key: string
  income: number
  expense: number
  /** Deposits minus withdrawals, jars left out. */
  savings: number
  /** Jars (savings categories left out of total savings) are off it and in `incomeUsedPct`, and nowhere else here. */
  net: number
  incomeUsedPct: number
  /** At the month's end. Null when the starting balance has no exchange rate. */
  balance: number | null
  /** How far the month moved the balance. */
  balanceNet: number
  /** Most expensive first. */
  categories: { categoryId: string; name: string; color: string; value: number }[]
  /** Rows with no rate that the figures leave out: this month's, and the earlier ones behind its balance. */
  unconvertible: number
  /** Every row dated in the month, with a rate or without. */
  rows: number
}

export function monthName(key: string): string {
  const [year, month] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
}

/** Nothing is logged. Rows can come to nothing, or have no rate, so the figures cannot tell. */
export function isQuiet(m: DashboardMonth): boolean {
  return m.rows === 0
}

/** What each of the four figures means, next to the month's income. Nothing more comes to a `past` month, so it is never "yet". */
export function monthChips(m: DashboardMonth, past: boolean): Record<'income' | 'expense' | 'savings' | 'net', string> {
  const nothing = past ? 'Nothing' : 'Nothing yet'
  if (isQuiet(m)) return { income: nothing, expense: nothing, savings: nothing, net: nothing }
  const noIncome = past ? 'No income' : 'No income yet'
  const ofIncome = (v: number) => (m.income > 0 ? `${Math.round((v / m.income) * 100)}% of income` : noIncome)
  const over = m.income > 0 ? Math.round((-m.net / m.income) * 100) : 0
  return {
    income: m.income > 0 ? `${m.incomeUsedPct}% spent or saved` : noIncome,
    expense: ofIncome(m.expense),
    savings: m.savings < 0 ? 'Withdrawn' : ofIncome(m.savings),
    net: over > 0 ? `${over}% over income` : m.income > 0 ? `${ofIncome(m.net)} left` : noIncome,
  }
}

export type SpendingRow = {
  name: string
  /** The category's own colour; null for the others together. */
  color: string | null
  value: number
  /** Of the month's expenses, in whole percent. */
  share: number
  change: string
}

const SHOWN = 4

/** The month's biggest categories, and the rest as one row, each against the month before. */
export function spendingRows(m: DashboardMonth, previous: DashboardMonth | null, anchor: string): SpendingRow[] {
  const all = m.categories.filter((c) => c.value > 0)
  // A single leftover takes no more room under its own name.
  const shown = all.length <= SHOWN + 1 ? all : all.slice(0, SHOWN)
  const others = all.slice(shown.length)

  const row = (name: string, color: string | null, list: DashboardMonth['categories']): SpendingRow => {
    const value = list.reduce((sum, c) => sum + c.value, 0)
    const ids = new Set(list.map((c) => c.categoryId))
    const before = previous?.categories.reduce((sum, c) => (ids.has(c.categoryId) ? sum + c.value : sum), 0) ?? null
    return {
      name, color, value,
      share: m.expense > 0 ? Math.round((value / m.expense) * 100) : 0,
      change: previous === null || before === null ? 'First month shown' : changeText(value - before, previous.key, anchor),
    }
  }

  const rows = shown.map((c) => row(c.name, c.color, [c]))
  return others.length === 0 ? rows : [...rows, row(`${others.length} others`, null, others)]
}

function changeText(change: number, previousKey: string, anchor: string): string {
  const month = monthName(previousKey)
  if (change === 0) return `Same as ${month}`
  return `${change > 0 ? '+' : '−'}${fmtAnchor(Math.abs(change), anchor)} on ${month}`
}
