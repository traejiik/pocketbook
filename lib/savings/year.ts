import type { OriginalMoney } from '@/lib/foreign-currencies'
import { monthName } from '@/lib/dashboard/months'
import { fmtSigned, shiftMonthKey } from '@/lib/format'
import { buildSavingsSummary, type SavingsMonth, type SavingsPotInput } from './summary'

/** One deposit or withdrawal, as the Savings page lists it. */
export type SavingsMovement = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  note: string | null
  /** Absolute amount in its own currency. */
  amount: number
  currency: string
  /** What was paid, when the ingest converted it. */
  original: OriginalMoney | null
  type: 'SAVINGS' | 'WITHDRAWAL'
  categoryId: string
  /** Absolute anchor value at the locked rate; null when it has no FX path. */
  anchorAmount: number | null
}

/** What the headline, the chart and the table are about: everything saved, or one pot. */
export type SavingsScope = {
  name: string
  total: number
  /** Oldest first, quiet months included. */
  months: SavingsMonth[]
  /** The rows of each month that has any, in the order they came in. */
  items: Map<string, SavingsMovement[]>
}

/**
 * The total (`chosen` null), or one pot. Both go through `buildSavingsSummary`, so a pot,
 * the total and the Dashboard can never disagree. Jars count only when there is nothing else.
 */
export function savingsScope(
  movements: SavingsMovement[],
  pots: SavingsPotInput[],
  chosen: string | null,
  todayMonth: string,
  anchor: string,
): SavingsScope {
  const pot = pots.find((p) => p.id === chosen)
  const counted = pots.filter((p) => p.includeInSavings)
  const included = pot ? [pot] : counted.length > 0 ? counted : pots
  const ids = new Set(included.map((p) => p.id))
  const rows = movements.filter((m) => ids.has(m.categoryId))

  const { total, months } = buildSavingsSummary(
    // A row without a rate adds nothing, but its month is still listed.
    rows.map((m) => ({ month: m.date.slice(0, 7), categoryId: m.categoryId, type: m.type, amount: m.anchorAmount ?? 0, n: 1 })),
    included.map((p) => ({ ...p, includeInSavings: true })),
    todayMonth,
    anchor,
  )

  const items = new Map<string, SavingsMovement[]>()
  for (const row of rows) {
    const key = row.date.slice(0, 7)
    const list = items.get(key)
    if (list) list.push(row)
    else items.set(key, [row])
  }
  return { name: pot ? pot.name : counted.length > 0 ? 'Total saved' : 'All pots', total, months, items }
}

export type YearColumn = {
  month: string
  /** Saved by the end of the month. */
  after: number
  net: number
  /** Percent of the chart. Nothing saved is a flat line, not a gap. */
  height: number
}

const LEAST = 3

/** Twelve columns, ending this month. The last is everything logged, also rows dated later. */
export function yearColumns(scope: SavingsScope, todayMonth: string): YearColumn[] {
  const byMonth = new Map(scope.months.map((m) => [m.month, m]))
  const columns = Array.from({ length: 12 }, (_, i) => {
    const month = shiftMonthKey(todayMonth, i - 11)
    const found = byMonth.get(month)
    return { month, after: month === todayMonth ? scope.total : found?.totalAfter ?? 0, net: found?.net ?? 0 }
  })
  const peak = Math.max(...columns.map((c) => c.after), 0)
  return columns.map((c) => ({ ...c, height: peak > 0 ? Math.max(LEAST, (c.after / peak) * 100) : LEAST }))
}

/** The last column is the current month, so it is the one that needs no name. */
export function yearHeadline(columns: YearColumn[], name: string, month: string, anchor: string): { label: string; figure: number; change: string } {
  const column = columns.find((c) => c.month === month) ?? columns[columns.length - 1]
  const current = column === columns[columns.length - 1]
  const when = current ? 'this month' : `in ${monthName(column.month)}`
  return {
    label: current ? name : `${name}, end of ${monthName(column.month)}`,
    figure: column.after,
    change: column.net === 0 ? `No change ${when}` : `${fmtSigned(column.net, anchor)} ${when}`,
  }
}
