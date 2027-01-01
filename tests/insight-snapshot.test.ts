import { beforeEach, describe, expect, it, vi } from 'vitest'

const kpis = { income: 300_000, expense: 120_000, savings: 0, withdrawn: 0, setAside: 0, net: 180_000, incomeUsedPct: 40, unconvertibleCount: 0, rows: 9 }

const mocks = vi.hoisted(() => ({
  reads: {
    getAnchorCurrency: vi.fn(async () => 'HUF'),
    getKpisBetween: vi.fn(),
    getExpensesByCategoryBetween: vi.fn(),
    getExpenseHighlightsBetween: vi.fn(),
    getMonthTrend: vi.fn(async () => [{ month: 'Dec', net: 1 }]),
    getUpcomingRenewals: vi.fn(),
    getRecurringRules: vi.fn(async () => []),
    getRecurringBudgetSummary: vi.fn(async () => ({})),
    getOpeningBalance: vi.fn(async () => ({ opening: 100 })),
    getBalanceMonthNet: vi.fn(async () => 50),
  },
  findMany: vi.fn(),
}))

vi.mock('@/lib/aggregations', () => mocks.reads)
vi.mock('@/lib/prisma', () => ({ prisma: { aiInsight: { findMany: mocks.findMany } } }))

import { collectInsightSnapshot } from '@/lib/insights/data'

const { reads } = mocks
const spent = (categoryId: string, name: string, value: number) => ({ categoryId, name, value, color: '#123456' })
const highlights = (...byCategory: [string, number][]) => ({
  expenseCount: 9,
  largest: [],
  byCategory: byCategory.map(([category, count]) => ({ category, count, largest: { description: category, amount: 1, date: '2027-01-02T00:00:00.000Z', recurring: false } })),
})

beforeEach(() => {
  vi.clearAllMocks()
  reads.getKpisBetween.mockResolvedValue(kpis)
  reads.getExpensesByCategoryBetween.mockImplementation(async (start: string) =>
    start === '2027-01-01' ? [spent('g', 'Groceries', 60_000)] : [spent('t', 'Travel', 90_000), spent('g', 'Food', 30_000)])
  reads.getExpenseHighlightsBetween.mockImplementation(async (start: string, end: string) =>
    start === '2027-01-01' ? highlights(['Groceries', 5])
      : end === '2026-12-11' ? highlights(['Travel', 1], ['Food', 2])
        : highlights(['Travel', 3], ['Food', 9]))
  reads.getUpcomingRenewals.mockResolvedValue([
    { rule: { name: 'Netflix', nextDue: new Date('2027-01-15T00:00:00Z'), category: { name: 'Subscriptions' } }, daysAway: 1, hufEquivalent: 4_990 },
  ])
  mocks.findMany.mockResolvedValue([{ monthCovered: '2026-12', content: 'December was calm. More.\n\nSecond.' }])
})

describe('a snapshot of part of a month', () => {
  it('asks for the same days of both months', async () => {
    await collectInsightSnapshot('2027-01-10')
    expect(reads.getKpisBetween.mock.calls).toEqual([['2027-01-01', '2027-01-11'], ['2026-12-01', '2026-12-11']])
    expect(reads.getExpensesByCategoryBetween.mock.calls).toEqual([['2027-01-01', '2027-01-11'], ['2026-12-01', '2026-12-11']])
  })

  it('leaves out what only means something for a whole month', async () => {
    const s = await collectInsightSnapshot('2027-01-10')
    expect(reads.getOpeningBalance).not.toHaveBeenCalled()
    expect(reads.getMonthTrend).not.toHaveBeenCalled()
    expect(s).toMatchObject({ balance: null, trend: [], verdict: 'steady' })
  })

  it('keeps a category that fell to nothing, and matches renamed ones by id', async () => {
    const { categories } = await collectInsightSnapshot('2027-01-10')
    expect(categories).toEqual([
      { id: 't', name: 'Travel', value: 0, prevValue: 90_000, prevCount: 1, prevMonthCount: 3 },
      { id: 'g', name: 'Groceries', value: 60_000, prevValue: 30_000, prevCount: 2, prevMonthCount: 9 },
    ])
  })

  it('measures a renewal from the last day covered', async () => {
    expect((await collectInsightSnapshot('2027-01-10')).upcoming).toEqual([
      { name: 'Netflix', category: 'Subscriptions', daysAway: 5, dueOn: '2027-01-15', amount: 4_990 },
    ])
  })

  it('reads earlier notes from earlier months, one each', async () => {
    const s = await collectInsightSnapshot('2027-01-10')
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { monthCovered: { lt: '2027-01' } }, distinct: ['monthCovered'], orderBy: [{ monthCovered: 'desc' }, { coversTo: 'desc' }], take: 3,
    }))
    expect(s.priorNotes).toEqual([{ monthName: 'December 2026', opening: 'December was calm.' }])
  })
})

describe('a snapshot of a whole month', () => {
  it('has the balance and the six months', async () => {
    const s = await collectInsightSnapshot('2027-01-31')
    expect(reads.getKpisBetween.mock.calls).toEqual([['2027-01-01', '2027-02-01'], ['2026-12-01', '2027-01-01']])
    expect(s.balance).toEqual({ carriedIn: 100, closing: 150 })
    expect(s.trend).toHaveLength(1)
  })

  it('has nothing due when it is written again months later', async () => {
    reads.getUpcomingRenewals.mockResolvedValue([
      { rule: { name: 'Netflix', nextDue: new Date('2027-06-15T00:00:00Z'), category: { name: 'Subscriptions' } }, daysAway: 1, hufEquivalent: 4_990 },
    ])
    expect((await collectInsightSnapshot('2027-01-31')).upcoming).toEqual([])
  })
})
