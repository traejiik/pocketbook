import { describe, expect, it, vi } from 'vitest'
import {
  ensureFallbackCategory,
  ingestSchema,
  matchRecurring,
  planIngest,
  type RecurringCandidate,
} from '@/lib/api/ingest'
import type { ResolverContext } from '@/lib/categorise/resolve'

const categories = [
  { id: 'groceries', name: 'Groceries', kind: 'EXPENSE' as const },
  { id: 'dining', name: 'Dining', kind: 'EXPENSE' as const },
  { id: 'salary', name: 'Salary', kind: 'INCOME' as const },
]
const resolver: ResolverContext = {
  rules: [{ id: 'rule-lidl', pattern: 'lidl', match: 'CONTAINS', categoryId: 'groceries', kind: 'EXPENSE', createdAt: '2026-12-01T00:00:00Z' }],
  history: { 'EXPENSE|wolt': { dining: 3, groceries: 1 } },
}
const ctx = { resolver, categories, today: new Date(Date.UTC(2026, 11, 6)) }
const huf = { amount: 3490, currency: 'HUF' as const }

function body(extra: Record<string, unknown>) {
  return ingestSchema.parse({ clientId: 'c1', amount: '3 490 Ft', ...extra })
}

describe('ingestSchema', () => {
  it('defaults to a shortcut expense and refuses other types', () => {
    expect(body({ merchant: 'LIDL' })).toMatchObject({ type: 'EXPENSE', source: 'shortcut' })
    expect(ingestSchema.safeParse({ clientId: 'c1', amount: 1, type: 'SAVINGS' }).success).toBe(false)
  })

  it('refuses a date that is not a calendar day', () => {
    expect(ingestSchema.safeParse({ clientId: 'c1', amount: 1, date: '2026-02-30' }).success).toBe(false)
    expect(ingestSchema.safeParse({ clientId: 'c1', amount: 1, date: '6/12/2026' }).success).toBe(false)
  })
})

describe('planIngest', () => {
  it('files by auto-file rule without review, passing the rule on', () => {
    const plan = planIngest(body({ merchant: 'LIDL Budapest' }), huf, ctx)
    expect(plan).toMatchObject({
      categorySource: 'rule', needsReview: false, merchant: 'lidl',
      input: { categoryId: 'groceries', categoryRuleId: 'rule-lidl', description: 'LIDL Budapest', amount: 3490, currency: 'HUF', type: 'EXPENSE' },
    })
  })

  it('applies a history match but marks it for review', () => {
    expect(planIngest(body({ merchant: 'WOLT' }), huf, ctx)).toMatchObject({
      categorySource: 'history', needsReview: true, input: { categoryId: 'dining' },
    })
  })

  it('leaves an unknown merchant to the fallback, for review', () => {
    expect(planIngest(body({ merchant: 'Corner shop' }), huf, ctx)).toMatchObject({
      categorySource: 'fallback', needsReview: true, input: { categoryId: null },
    })
  })

  it('trusts a category named by id or name, within the type', () => {
    expect(planIngest(body({ merchant: 'LIDL', categoryId: 'dining' }), huf, ctx))
      .toMatchObject({ categorySource: 'id', needsReview: false, input: { categoryId: 'dining' } })
    expect(planIngest(body({ merchant: 'LIDL', categoryName: 'dINING' }), huf, ctx))
      .toMatchObject({ categorySource: 'name', input: { categoryId: 'dining' } })
    expect(planIngest(body({ merchant: 'LIDL', categoryId: 'salary' }), huf, ctx)).toEqual({ error: 'Category not found' })
    expect(planIngest(body({ merchant: 'LIDL', categoryName: 'Nope' }), huf, ctx)).toEqual({ error: 'Category not found' })
  })

  it('uses the sent date verbatim, and the server day only when none is sent', () => {
    expect(planIngest(body({ merchant: 'LIDL', date: '2026-12-07' }), huf, ctx)).toMatchObject({ input: { date: '2026-12-07' } })
    expect(planIngest(body({ merchant: 'LIDL' }), huf, ctx)).toMatchObject({ input: { date: '2026-12-06' } })
  })

  it('needs a merchant or description', () => {
    expect(planIngest(body({ merchant: '   ' }), huf, ctx)).toEqual({ error: 'Missing merchant' })
    expect(planIngest(body({ description: 'Coffee' }), huf, ctx)).toMatchObject({ input: { description: 'Coffee' } })
  })
})

describe('matchRecurring', () => {
  const spotify: RecurringCandidate = {
    id: 'rule-spotify', name: 'Spotify Premium', amount: -2190, currency: 'HUF', categoryId: 'subs',
    nextDue: '2026-12-08', rows: [],
  }
  const pay = { merchant: 'spotify', amount: 2190, currency: 'HUF', date: '2026-12-06' }

  it('settles the next occurrence when it falls due within three days', () => {
    expect(matchRecurring(pay, [spotify])).toEqual({
      settle: { ruleId: 'rule-spotify', categoryId: 'subs', expectedDueDate: '2026-12-08' },
    })
    expect(matchRecurring({ ...pay, date: '2026-12-08' }, [spotify])).toMatchObject({ settle: { ruleId: 'rule-spotify' } })
    expect(matchRecurring({ ...pay, date: '2026-12-04' }, [spotify])).toBeNull()
  })

  it('treats a payment after the generated charge as that charge', () => {
    const generated = { ...spotify, nextDue: '2027-01-05', rows: [{ id: 'tx-gen', date: '2026-12-05', coversDueDate: null }] }
    expect(matchRecurring(pay, [generated])).toEqual({ duplicateOf: 'tx-gen' })
    const early = { ...spotify, nextDue: '2027-01-05', rows: [{ id: 'tx-early', date: '2026-12-01', coversDueDate: '2026-12-05' }] }
    expect(matchRecurring(pay, [early])).toEqual({ duplicateOf: 'tx-early' })
  })

  it('ignores another currency, an amount more than 3% off, or another merchant', () => {
    expect(matchRecurring({ ...pay, currency: 'EUR' }, [spotify])).toBeNull()
    expect(matchRecurring({ ...pay, amount: 2300 }, [spotify])).toBeNull()
    expect(matchRecurring({ ...pay, amount: 2250 }, [spotify])).toMatchObject({ settle: {} })
    expect(matchRecurring({ ...pay, merchant: 'lidl' }, [spotify])).toBeNull()
    expect(matchRecurring({ ...pay, merchant: '' }, [spotify])).toBeNull()
  })

  it('picks the nearest due date when two rules match', () => {
    const later = { ...spotify, id: 'rule-later', nextDue: '2026-12-09' }
    expect(matchRecurring(pay, [later, spotify])).toMatchObject({ settle: { ruleId: 'rule-spotify' } })
  })
})

describe('ensureFallbackCategory', () => {
  it('upserts one grey Uncategorised per kind', async () => {
    const upsert = vi.fn().mockResolvedValue({ id: 'uncat', name: 'Uncategorised' })
    const client = { category: { upsert }, recurringRule: {} } as never
    expect(await ensureFallbackCategory(client, 'EXPENSE')).toEqual({ id: 'uncat', name: 'Uncategorised' })
    expect(upsert).toHaveBeenCalledWith({
      where: { name_kind: { name: 'Uncategorised', kind: 'EXPENSE' } },
      create: { name: 'Uncategorised', kind: 'EXPENSE', color: '#8E97A8' },
      update: {},
      select: { id: true, name: true },
    })
  })
})

describe('resolver history', () => {
  it('ignores rows still waiting for review', async () => {
    const groupBy = vi.fn().mockResolvedValue([])
    const client = {
      categoryRule: { findMany: vi.fn().mockResolvedValue([]) },
      category: { findMany: vi.fn().mockResolvedValue([]) },
      transaction: { groupBy },
    }
    const { loadResolverContext } = await import('@/lib/categorise/context')
    await loadResolverContext(client as never, new Date(Date.UTC(2026, 11, 6)))
    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ needsReview: false }) }))
  })
})
