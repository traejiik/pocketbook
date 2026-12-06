import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findDueRules: vi.fn(),
  findRule: vi.fn(),
  createMany: vi.fn(),
  updateRule: vi.fn(),
  transaction: vi.fn(),
}))

const txClient = {
  transaction: { createManyAndReturn: mocks.createMany },
  recurringRule: { findUnique: mocks.findRule, update: mocks.updateRule },
  $queryRaw: vi.fn().mockResolvedValue([{ id: 'rule-rent' }]),
}

vi.mock('@/lib/prisma', () => ({
  prisma: {
    recurringRule: { findMany: mocks.findDueRules },
    $transaction: mocks.transaction,
  },
}))

// Generated rows freeze their FX rate; that behaviour is covered in fx-lock.test.ts.
// Stub it here so the sync test stays focused on date/installment planning.
vi.mock('@/lib/fx', () => ({
  lockRate: vi.fn(async () => ({ fxRate: 1, fxAnchor: 'HUF' })),
}))

// Dates are constructed in UTC throughout — `@db.Date` stores the UTC calendar
// day, and the engine now matches, so these assertions hold in any timezone.
const today = new Date(Date.UTC(2026, 4, 29))

function dateStr(value: Date) {
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

function rule(overrides = {}) {
  return {
    id: 'rule-rent',
    name: 'Rent',
    amount: 210000,
    currency: 'HUF',
    cycle: 'MONTHLY',
    cycleInterval: 1,
    nextDue: new Date(Date.UTC(2026, 2, 5)),
    anchorDay: null as number | null,
    kind: 'EXPENSE',
    categoryId: 'cat_rent',
    installmentPaid: null,
    installmentTotal: null,
    transactions: [],
    ...overrides,
  } as const
}

describe('planDueRecurringRule', () => {
  it('logs all missed monthly due dates, signs expenses negative, and advances nextDue', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    const plan = planDueRecurringRule(rule(), today)

    expect(plan.nextDue).toBe('2026-06-05')
    expect(plan.archived).toBe(false)
    expect(plan.installmentPaid).toBeNull()
    expect(plan.transactions.map((tx) => tx.date)).toEqual([
      '2026-03-05',
      '2026-04-05',
      '2026-05-05',
    ])
    expect(plan.transactions[0]).toMatchObject({
      amount: -210000,
      type: 'EXPENSE',
      recurringRuleId: 'rule-rent',
    })
  })

  it('skips already-linked transactions while still advancing the rule', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    const plan = planDueRecurringRule(rule({
      transactions: [{ date: new Date(Date.UTC(2026, 3, 5)) }],
    }), today)

    expect(plan.nextDue).toBe('2026-06-05')
    expect(plan.transactions.map((tx) => tx.date)).toEqual(['2026-03-05', '2026-05-05'])
  })

  it('never regenerates an occurrence that was logged early', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    // Paid on 2 Apr for the 5 Apr due date; the row sits on a different day.
    const plan = planDueRecurringRule(rule({
      transactions: [{ date: new Date(Date.UTC(2026, 3, 2)), coversDueDate: new Date(Date.UTC(2026, 3, 5)) }],
    }), today)

    expect(plan.transactions.map((tx) => tx.date)).toEqual(['2026-03-05', '2026-05-05'])
  })

  it('increments installments and archives rules when the final payment is logged', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    const plan = planDueRecurringRule(rule({
      id: 'rule-phone',
      name: 'Phone plan',
      amount: 6500,
      nextDue: new Date(Date.UTC(2026, 4, 20)),
      installmentPaid: 14,
      installmentTotal: 15,
    }), today)

    expect(plan.transactions.map((tx) => tx.date)).toEqual(['2026-05-20'])
    expect(plan.installmentPaid).toBe(15)
    expect(plan.archived).toBe(true)
    expect(plan.nextDue).toBe('2026-06-20')
  })

  it('logs only the remaining fortnightly installments across year end', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    const plan = planDueRecurringRule(rule({
      cycle: 'WEEKLY', cycleInterval: 2, anchorDay: null,
      nextDue: new Date('2025-12-22'), installmentTotal: 3, installmentPaid: 1,
    }), new Date('2026-02-02'))

    expect(plan.transactions.map((tx) => tx.date)).toEqual(['2025-12-22', '2026-01-05'])
    expect(plan.nextDue).toBe('2026-02-16')
    expect(plan.installmentPaid).toBe(3)
    expect(plan.archived).toBe(true)
  })

  it('logs annual income as positive and advances by year', async () => {
    const { planDueRecurringRule } = await import('@/lib/recurring/sync')
    const plan = planDueRecurringRule(rule({
      name: 'Bonus',
      amount: 1000,
      cycle: 'ANNUAL',
      nextDue: new Date(Date.UTC(2026, 4, 1)),
      kind: 'INCOME',
      categoryId: 'cat_salary',
    }), today)

    expect(plan.nextDue).toBe('2027-05-01')
    expect(plan.transactions).toHaveLength(1)
    expect(plan.transactions[0]).toMatchObject({ amount: 1000, type: 'INCOME' })
  })
})

describe('syncDueRecurringRules', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.UTC(2026, 4, 29, 9)))
    vi.resetModules()
    mocks.findDueRules.mockResolvedValue([{ id: 'rule-rent' }])
    mocks.findRule.mockResolvedValue(rule())
    mocks.createMany.mockImplementation(async ({ data }: { data: { date: Date }[] }) => data.map(({ date }) => ({ date })))
    mocks.updateRule.mockResolvedValue({})
    mocks.transaction.mockImplementation(async (callback) => callback(txClient))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates due transactions and updates nextDue atomically', async () => {
    const { syncDueRecurringRules } = await import('@/lib/recurring/sync')

    const result = await syncDueRecurringRules()

    expect(mocks.transaction).toHaveBeenCalledOnce()
    expect(mocks.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          description: 'Rent',
          amount: -210000,
          recurringRuleId: 'rule-rent',
          source: 'RECURRING',
        }),
      ]),
      select: { date: true },
      skipDuplicates: true,
    })
    const [{ data }] = mocks.createMany.mock.calls[0]
    expect(data.map((tx: { date: Date }) => dateStr(tx.date))).toEqual([
      '2026-03-05',
      '2026-04-05',
      '2026-05-05',
    ])
    // Stored as UTC midnight so `@db.Date` persists the intended calendar day in
    // any timezone — a local-midnight Date here would shift the day in UTC+N.
    expect(data[0].date.toISOString()).toBe('2026-03-05T00:00:00.000Z')
    expect(mocks.updateRule).toHaveBeenCalledWith({
      where: { id: 'rule-rent' },
      data: expect.objectContaining({ nextDue: new Date(Date.UTC(2026, 5, 5)), archived: false }),
    })
    expect(result.rulesProcessed).toBe(1)
    expect(result.transactionsCreated).toBe(3)
    expect(result.created.map((tx) => tx.date)).toEqual(['2026-03-05', '2026-04-05', '2026-05-05'])
  })

  it.each([
    ['MONTHLY', 31, ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']],
    ['ANNUAL', 29, ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29', '2029-02-28']],
    ['WEEKLY', null, ['2026-12-18', '2027-01-01', '2027-01-15', '2027-01-29']],
  ] as const)('keeps the %s billing day across independent sync runs', async (cycle, anchorDay, occurrences) => {
    const { syncDueRecurringRules } = await import('@/lib/recurring/sync')
    const day = (iso: string) => new Date(`${iso}T00:00:00Z`)
    let stored = rule({ cycle, cycleInterval: cycle === 'WEEKLY' ? 2 : 1, anchorDay, nextDue: day(occurrences[0]) })
    mocks.findRule.mockImplementation(async () => stored)
    mocks.updateRule.mockImplementation(async ({ data }) => { stored = { ...stored, ...data } })

    for (const [i, occurrence] of occurrences.slice(0, -1).entries()) {
      const result = await syncDueRecurringRules(day(occurrence))
      expect(result.created.map((tx) => tx.date)).toEqual([occurrence])
      expect(dateStr(stored.nextDue)).toBe(occurrences[i + 1])
    }
  })
})
