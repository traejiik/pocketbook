import type { InsightSnapshot } from '@/lib/insights/data'
import { periodFor } from '@/lib/insights/period'

type Category = InsightSnapshot['categories'][number]

/** A category in a snapshot. Its id is its name, and it had several expenses last month unless told otherwise. */
export function cat(name: string, value: number, prevValue: number | null, over: Partial<Category> = {}): Category {
  const before = prevValue === null ? 0 : 5
  return { id: name, name, value, prevValue, prevCount: before, prevMonthCount: before, ...over }
}

// The real August 2026 ledger, as the notes read by hand in September were given
// it. Every "invented" case below is a figure one of those notes actually wrote.
export const august: InsightSnapshot = {
  period: periodFor('2026-08-31'),
  anchor: 'HUF',
  kpis: {
    income: 585_140,
    expense: 468_482,
    savings: 50_000,
    withdrawn: 0,
    setAside: 0,
    net: 66_658,
    operatingNet: 116_658,
    savingsRate: 9,
    unconvertibleCount: 0,
  },
  prev: { income: 287_505, expense: 289_708, savings: 0, operatingNet: -2_203 },
  categories: [
    cat('Housing', 150_000, 150_000),
    cat('Other Expense', 120_734, 7_963),
    cat('Food & Groceries', 86_165, 38_947),
    cat('Subscriptions', 32_920, 35_238),
    cat('Fitness', 29_570, 1_190),
    cat('Eating Out', 21_293, 12_920),
  ],
  trend: [
    { month: 'Mar', net: 0 },
    { month: 'Apr', net: 0 },
    { month: 'May', net: 66_372 },
    { month: 'Jun', net: 2_416 },
    { month: 'Jul', net: -2_203 },
    { month: 'Aug', net: 66_658 },
  ],
  largest: [
    { description: 'Rent', category: 'Housing', amount: 150_000, date: '2026-08-10T00:00:00.000Z' },
    { description: 'AirPods Pro 3', category: 'Other Expense', amount: 89_897, date: '2026-08-22T00:00:00.000Z' },
    { description: 'Spar Groceries', category: 'Food & Groceries', amount: 22_201, date: '2026-08-15T00:00:00.000Z' },
  ],
  // Counts are illustrative; the largest per category follow the real ledger
  // where the notes quoted them (AirPods, Spar, Rent).
  categoryDetail: [
    { category: 'Housing', count: 1, largest: { description: 'Rent', amount: 150_000, date: '2026-08-10T00:00:00.000Z', recurring: true } },
    { category: 'Other Expense', count: 4, largest: { description: 'AirPods Pro 3', amount: 89_897, date: '2026-08-22T00:00:00.000Z', recurring: false } },
    { category: 'Food & Groceries', count: 14, largest: { description: 'Spar Groceries', amount: 22_201, date: '2026-08-15T00:00:00.000Z', recurring: false } },
    { category: 'Subscriptions', count: 6, largest: { description: 'ChatGPT Plus', amount: 8_990, date: '2026-08-05T00:00:00.000Z', recurring: true } },
    { category: 'Fitness', count: 3, largest: { description: 'Gym membership', amount: 18_900, date: '2026-08-02T00:00:00.000Z', recurring: false } },
    { category: 'Eating Out', count: 9, largest: { description: 'Dinner', amount: 6_450, date: '2026-08-19T00:00:00.000Z', recurring: false } },
  ],
  expenseCount: 42,
  upcoming: [
    { name: 'PS Plus Extra', category: 'Subscriptions', daysAway: 20, dueOn: '2026-09-20', amount: 5_590 },
    { name: 'Rent', category: 'Housing', daysAway: 22, dueOn: '2026-09-22', amount: 150_000 },
  ],
  installments: [],
  committed: {
    monthlyIncome: 585_140,
    monthlyExpenses: 200_871,
    monthlySavings: 50_000,
    netUsable: 0,
    expenseRatio: 0.34,
    hasNormalisedCadences: true,
    expensesByCategory: [],
  },
  priorNotes: [
    { monthName: 'June 2026', opening: 'Your income for June 2026 came in at 277,047 Ft, which is a stable amount.' },
  ],
  verdict: 'steady',
}

/** The first ten days of January: money is out before the salary is in, and nothing is wrong. */
export const january: InsightSnapshot = {
  ...august,
  period: periodFor('2027-01-10'),
  kpis: { income: 300_000, expense: 120_000, savings: 0, withdrawn: 0, setAside: 0, net: 180_000, operatingNet: 180_000, savingsRate: 0, unconvertibleCount: 0 },
  prev: { income: 290_000, expense: 95_000, savings: 0, operatingNet: 195_000 },
  categories: [cat('Groceries', 72_100, 33_900), cat('Eating Out', 21_300, 12_900)],
  trend: [],
  largest: [{ description: 'Spar weekly shop', category: 'Groceries', amount: 16_200, date: '2027-01-08T00:00:00.000Z' }],
  categoryDetail: [
    { category: 'Groceries', count: 6, largest: { description: 'Spar weekly shop', amount: 16_200, date: '2027-01-08T00:00:00.000Z', recurring: false } },
    { category: 'Eating Out', count: 4, largest: { description: 'Dinner', amount: 7_400, date: '2027-01-03T00:00:00.000Z', recurring: false } },
  ],
  expenseCount: 14,
  upcoming: [],
  priorNotes: [{ monthName: 'December 2026', opening: 'December closed with 116 658 Ft left.' }],
  balance: null,
  verdict: 'steady',
}
