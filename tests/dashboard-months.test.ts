import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  settingsFindUnique: vi.fn(),
  queryRaw: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { findMany: mocks.findMany },
    appSettings: { findUnique: mocks.settingsFindUnique },
    $queryRaw: mocks.queryRaw,
  },
}))
// Same as in aggregations.test.ts: one for one, and no path for `XXX`.
vi.mock('@/lib/fx', () => ({
  toAnchor: vi.fn(async (amount: number) => amount),
  frozenToAnchor: vi.fn(async (amount: number, currency: string) => (currency === 'XXX' ? null : amount)),
}))
vi.mock('next/cache', () => ({ unstable_cache: <T>(fn: T) => fn, revalidateTag: vi.fn() }))

import { getDashboardMonths } from '@/lib/aggregations'
import { toAnchor } from '@/lib/fx'

type Range = { where: { type?: string; date: { gte: Date; lt: Date } } }

function row(date: string, amount: number, type = 'INCOME', currency = 'HUF') {
  return {
    date: new Date(`${date}T00:00:00.000Z`), amount, type, currency, fxRate: null, fxAnchor: null,
    categoryId: 'c1', category: { name: 'Food', color: '#3FA66B', includeInSavings: true },
  }
}

/** Answers each month's read with the rows that fall inside it. */
function ledger(...rows: ReturnType<typeof row>[]) {
  mocks.findMany.mockImplementation(async ({ where }: Range) => rows.filter((r) =>
    r.date >= where.date.gte && r.date < where.date.lt && (!where.type || r.type === where.type)))
}

/** The running balance: one opening for every month, and what each month adds to it. */
function balances(opening: number, netByMonthStart: Record<string, number>, left = 0) {
  mocks.queryRaw.mockImplementation(async (...args: unknown[]) => {
    const group = (type: string, total: number, currency = 'HUF', n = 1) =>
      ({ type, currency, fxRate: null, fxAnchor: null, total: String(total), n: String(n) })
    const start = (args[2] as { values?: unknown[] } | undefined)?.values?.[0] as string | undefined
    if (!start) return [group('INCOME', opening), ...(left ? [group('EXPENSE', 999, 'XXX', left)] : [])]
    const net = netByMonthStart[start] ?? 0
    return net === 0 ? [] : [group(net > 0 ? 'INCOME' : 'EXPENSE', Math.abs(net))]
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'))
  ledger()
  balances(0, {})
  mocks.settingsFindUnique.mockResolvedValue(null)
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('getDashboardMonths', () => {
  it('returns the months in order, across a year', async () => {
    vi.setSystemTime(new Date('2027-02-10T12:00:00.000Z'))
    expect((await getDashboardMonths(7)).map((m) => m.key)).toEqual([
      '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02',
    ])
  })

  it('gives each month its own figures and categories', async () => {
    ledger(row('2026-05-31', 700), row('2026-06-01', 1000), row('2026-06-30', 250, 'EXPENSE'), row('2026-07-01', 9))
    const months = await getDashboardMonths(2)
    expect(months[0]).toMatchObject({ key: '2026-05', income: 700, expense: 0, net: 700, categories: [] })
    expect(months[1]).toMatchObject({
      key: '2026-06', income: 1000, expense: 250, net: 750, incomeUsedPct: 25,
      categories: [{ categoryId: 'c1', name: 'Food', color: '#3FA66B', value: 250 }],
    })
  })

  it('adds each month its own opening', async () => {
    balances(100_000, { '2026-06-01': 50_000 })
    const months = await getDashboardMonths(7)
    expect(months.map((m) => m.balance)).toEqual([100_000, 100_000, 100_000, 100_000, 100_000, 100_000, 150_000])
    expect(months.at(-1)!.balanceNet).toBe(50_000)
  })

  it('has no balance, but keeps its figures, when the starting balance has no rate', async () => {
    mocks.settingsFindUnique.mockResolvedValue({
      openingBalance: '250', openingBalanceCurrency: 'GBP', openingBalanceMonth: '2026-06',
    })
    vi.mocked(toAnchor).mockResolvedValueOnce(null)
    ledger(row('2026-06-02', 10_000))
    const [month] = await getDashboardMonths(1)
    expect(month.balance).toBeNull()
    expect(month.income).toBe(10_000)
  })

  it('counts rows it had to leave out', async () => {
    ledger(row('2026-06-02', 40, 'EXPENSE', 'XXX'))
    balances(100, {}, 1)
    const [month] = await getDashboardMonths(1)
    expect(month.unconvertible).toBe(2)
    expect(month.expense).toBe(0)
  })

  it('counts every row of the month, with a rate or without', async () => {
    ledger(row('2026-06-02', 1000), row('2026-06-03', 5, 'EXPENSE', 'XXX'))
    const [june] = await getDashboardMonths(1)
    expect(june).toMatchObject({ rows: 2, unconvertible: 1 })
  })
})
