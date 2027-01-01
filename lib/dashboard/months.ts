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
}
