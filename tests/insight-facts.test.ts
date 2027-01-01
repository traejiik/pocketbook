import { describe, expect, it } from 'vitest'
import type { InsightSnapshot } from '@/lib/insights/data'
import { factsOf, readFacts } from '@/lib/insights/facts'
import { pickStory } from '@/lib/insights/story'
import { august } from './fixtures/insight-august-2026'

const facts = (s: InsightSnapshot) => factsOf(s, pickStory(s))
const quiet = { ...august, categories: august.categories.map((c) => ({ ...c, prevValue: c.value })) }

describe('the facts saved with a note', () => {
  it('hold what moved and what was behind it', () => {
    expect(facts(august)).toEqual({
      v: 1,
      anchor: 'HUF',
      headline: { id: 'Other Expense', name: 'Other Expense', value: 120_734, prevValue: 7_963, largest: { description: 'AirPods Pro 3', amount: 89_897 } },
      quiet: null,
      also: { id: 'Food & Groceries', name: 'Food & Groceries' },
      action: { kind: 'leave-alone', description: 'AirPods Pro 3', amount: 89_897 },
    })
  })

  it('hold the totals and the largest category in a quiet period', () => {
    expect(facts(quiet)).toMatchObject({
      headline: null,
      also: null,
      quiet: { expense: 468_482, prevExpense: 289_708, biggest: { id: 'Housing', name: 'Housing', value: 150_000 } },
    })
  })

  it.each([
    ['one purchase', august],
    ['quiet', quiet],
    ['overspent', { ...august, verdict: 'deficit' as const }],
    ['a renewal', { ...august, categoryDetail: [], upcoming: [{ name: 'Plan', category: 'Other Expense', daysAway: 3, dueOn: '2026-09-03', amount: 9 }] }],
    ['watch', { ...august, categoryDetail: [], upcoming: [] }],
  ])('survive the database: %s', (_, s) => {
    expect(facts(s)).not.toBeNull()
    expect(readFacts(JSON.parse(JSON.stringify(facts(s))))).toEqual(facts(s))
  })

  it.each([null, undefined, {}, { v: 2 }, 'x', { ...facts(august), action: { kind: 'new-kind' } }])('reads %j as no facts', (x) => expect(readFacts(x)).toBeNull())

  it('a month with no story has none', () => expect(factsOf(august, null)).toBeNull())
})
