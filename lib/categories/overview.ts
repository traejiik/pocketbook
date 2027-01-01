import type { CategoryRow } from '@/components/categories/CategoryForm'
import type { CategoryMonth } from '@/lib/aggregations'
import { lastCheckPoint, type CheckPoint } from '@/lib/checkpoints'
import { shiftMonthKey } from '@/lib/format'
import type { CategoryKindName } from '@/lib/transactions/type'

export type DrawerRow = { category: CategoryRow; total: number; count: number; missing: number }
/** `missing` is how many rows have no exchange rate: counted, and not in `total`. */
export type CategoryDrawer = { kind: CategoryKindName; total: number; missing: number; rows: DrawerRow[] }

export type CategoryHighlights = {
  used: { category: CategoryRow; count: number } | null
  unusual: { category: CategoryRow; usual: number; now: number; point: CheckPoint } | null
  steady: { category: CategoryRow; each: number; exact: boolean }[]
}

const KINDS: CategoryKindName[] = ['EXPENSE', 'INCOME', 'SAVINGS']
/** How far from its average a month may be and still be "the same". */
const STEADY = 0.03
/** How far from usual is worth saying. */
const UNUSUAL = 0.1

const cents = (n: number) => Math.round(n * 100) / 100 || 0
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const average = (list: number[]) => sum(list) / list.length

/** Looks up one category's month, with zeros for a month it has no rows in. */
function monthly(months: CategoryMonth[]) {
  const byKey = new Map(months.map((m) => [`${m.categoryId} ${m.month}`, m]))
  return (categoryId: string, month: string): CategoryMonth =>
    byKey.get(`${categoryId} ${month}`) ?? { categoryId, month, parts: [0, 0, 0], count: 0, missing: 0 }
}

/** What a category did in `month` and the two before it. */
function lastThree(at: ReturnType<typeof monthly>, category: CategoryRow, month: string): DrawerRow {
  const three = [0, -1, -2].map((back) => at(category.id, shiftMonthKey(month, back)))
  return {
    category,
    total: cents(sum(three.flatMap((m) => m.parts))),
    count: sum(three.map((m) => m.count)),
    missing: sum(three.map((m) => m.missing)),
  }
}

/** Expenses, Income and Savings over three months, each with its largest category first. */
export function categoryDrawers(categories: CategoryRow[], months: CategoryMonth[], month: string): CategoryDrawer[] {
  const at = monthly(months)
  return KINDS.map((kind) => {
    const rows = categories
      .filter((c) => c.kind === kind)
      .map((c) => lastThree(at, c, month))
      .sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || b.total - a.total || a.category.name.localeCompare(b.category.name))
    // A jar is left out of total savings (rule 27), and so are its missing rates.
    const counted = rows.filter((r) => r.category.includeInSavings)
    return { kind, total: cents(sum(counted.map((r) => r.total))), missing: sum(counted.map((r) => r.missing)), rows }
  })
}

/** What stands out among expenses. `today` is `YYYY-MM-DD`. */
export function categoryHighlights(categories: CategoryRow[], months: CategoryMonth[], today: string): CategoryHighlights {
  const at = monthly(months)
  const month = today.slice(0, 7)
  const expenses = categories.filter((c) => c.kind === 'EXPENSE')

  const [used] = expenses
    .map((c) => lastThree(at, c, month))
    .filter((r) => r.count >= 2)
    .sort((a, b) => b.count - a.count || b.total - a.total)

  return {
    used: used ? { category: used.category, count: used.count } : null,
    unusual: furthestFromUsual(expenses, at, lastCheckPoint(today)),
    steady: expenses
      .flatMap((category) => {
        const full = [1, 2, 3].map((back) => at(category.id, shiftMonthKey(month, -back)))
        const totals = full.map((m) => cents(sum(m.parts)))
        const each = average(totals)
        const same = full.every((m) => m.missing === 0) && totals.every((t) => t > 0 && Math.abs(t - each) <= each * STEADY)
        return same ? [{ category, each, exact: totals.every((t) => t === totals[0]) }] : []
      })
      .sort((a, b) => b.each - a.each)
      .slice(0, 2),
  }
}

/** The category furthest, in money, from the average of the same days in the three months before. */
function furthestFromUsual(expenses: CategoryRow[], at: ReturnType<typeof monthly>, point: CheckPoint): CategoryHighlights['unusual'] {
  const spent = (m: CategoryMonth) => sum(m.parts.slice(0, point.parts))
  const [furthest] = expenses
    .flatMap((category) => {
      const before = [1, 2, 3].map((back) => at(category.id, shiftMonthKey(point.month, -back)))
      const current = at(category.id, point.month)
      if (before.some((m) => m.count === 0) || [current, ...before].some((m) => m.missing > 0)) return []
      // Part way through a month, a single bill paid a few days early would look like a rise.
      if (point.parts < 3 && sum(before.map((m) => m.count)) < 6) return []
      const usual = cents(average(before.map(spent)))
      const now = cents(spent(current))
      return now === usual || Math.abs(now - usual) < usual * UNUSUAL ? [] : [{ category, usual, now, point }]
    })
    .sort((a, b) => Math.abs(b.now - b.usual) - Math.abs(a.now - a.usual))
  return furthest ?? null
}
