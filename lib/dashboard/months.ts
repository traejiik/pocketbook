import { fmtAnchor } from '@/lib/format'

/** What the Dashboard knows about one month. Amounts are in the main currency. */
export type DashboardMonth = {
  /** `YYYY-MM`. */
  key: string
  income: number
  expense: number
  /** Deposits minus withdrawals, jars left out. */
  savings: number
  /** The same for jars (savings categories left out of total savings). */
  setAside: number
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

/** What each of the four figures means, next to the month's income. */
export function monthChips(m: DashboardMonth, anchor: string): Record<'income' | 'expense' | 'savings' | 'net', string> {
  if (isQuiet(m)) return { income: 'Nothing yet', expense: 'Nothing yet', savings: 'Nothing yet', net: 'Nothing yet' }
  const ofIncome = (v: number) => (m.income > 0 ? `${Math.round((v / m.income) * 100)}% of income` : 'No income yet')
  // Jars come off Net without showing under Savings, so Net says so. Otherwise the four
  // figures would not add up.
  const jars = anchor === 'HUF' ? Math.round(m.setAside) : Math.round(m.setAside * 100) / 100
  return {
    income: m.income > 0 ? `${m.incomeUsedPct}% used` : 'No income yet',
    expense: ofIncome(m.expense),
    savings: m.savings < 0 ? 'More taken out' : ofIncome(m.savings),
    net: jars !== 0 ? `${fmtAnchor(Math.abs(jars), anchor)} ${jars > 0 ? 'into' : 'out of'} jars`
      : m.net < 0 ? 'More out than in'
      : m.income > 0 ? `${ofIncome(m.net)} left`
      : 'No income yet',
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
