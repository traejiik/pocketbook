import { describe, expect, it } from 'vitest'
import { compactResolverContext, type ResolverContext, type ResolverRule } from '@/lib/categorise/resolve'
import { ruleOfferFor, sheetFiling } from '@/lib/categorise/sheet'

const lidl: ResolverRule = {
  id: 'r-lidl', pattern: 'lidl', match: 'CONTAINS', categoryId: 'groceries', kind: 'EXPENSE', createdAt: '2026-01-01T00:00:00.000Z',
}
const ctx: ResolverContext = {
  rules: [lidl],
  history: { 'EXPENSE|wolt': { dining: 4 }, 'EXPENSE|spar': { groceries: 1, household: 1 } },
}
const eligible = new Set(['groceries', 'dining', 'household'])

describe('sheetFiling', () => {
  it('applies a matching rule', () => {
    expect(sheetFiling('VISA 1234 LIDL BP', 'EXPENSE', ctx, eligible, false)).toEqual({
      apply: { categoryId: 'groceries', ruleId: 'r-lidl', pattern: 'lidl' },
      suggestedId: null,
    })
  })

  it('only suggests from history', () => {
    expect(sheetFiling('Wolt*Budapest', 'EXPENSE', ctx, eligible, false)).toEqual({ apply: null, suggestedId: 'dining' })
  })

  it('does nothing once a chip was picked', () => {
    expect(sheetFiling('Lidl', 'EXPENSE', ctx, eligible, true)).toEqual({ apply: null, suggestedId: null })
  })

  it('ignores a category that is not on screen', () => {
    expect(sheetFiling('Lidl', 'EXPENSE', ctx, new Set(['dining']), false)).toEqual({ apply: null, suggestedId: null })
  })

  it('does nothing for an empty or merchantless description', () => {
    expect(sheetFiling('', 'EXPENSE', ctx, eligible, false).apply).toBeNull()
    expect(sheetFiling('VISA 1234', 'EXPENSE', ctx, eligible, false).suggestedId).toBeNull()
  })
})

describe('ruleOfferFor', () => {
  it('offers the merchant when an edit moves the category', () => {
    expect(ruleOfferFor({ categoryId: 'household' }, { description: 'Wolt*Budapest', type: 'EXPENSE', categoryId: 'dining' }, ctx))
      .toEqual({ merchant: 'wolt', categoryId: 'dining' })
  })

  it('stays quiet when the category did not change', () => {
    expect(ruleOfferFor({ categoryId: 'dining' }, { description: 'Wolt', type: 'EXPENSE', categoryId: 'dining' }, ctx)).toBeNull()
  })

  it('stays quiet when a rule already files it there', () => {
    expect(ruleOfferFor({ categoryId: 'household' }, { description: 'LIDL 22', type: 'EXPENSE', categoryId: 'groceries' }, ctx)).toBeNull()
  })

  it('still offers when a rule files it elsewhere (the action reports the clash)', () => {
    expect(ruleOfferFor({ categoryId: 'groceries' }, { description: 'Lidl', type: 'EXPENSE', categoryId: 'household' }, ctx))
      .toEqual({ merchant: 'lidl', categoryId: 'household' })
  })

  it('stays quiet without a merchant', () => {
    expect(ruleOfferFor({ categoryId: 'a' }, { description: 'POS 1234', type: 'EXPENSE', categoryId: 'b' }, ctx)).toBeNull()
  })
})

describe('compactResolverContext', () => {
  it('keeps every rule and only history that can suggest', () => {
    const compact = compactResolverContext(ctx)
    expect(compact.rules).toEqual([lidl])
    expect(compact.history).toEqual({ 'EXPENSE|wolt': { dining: 4 } })
  })

  it('keeps the busiest merchants under the limit', () => {
    const busy: ResolverContext = {
      rules: [],
      history: { 'EXPENSE|a': { x: 2 }, 'EXPENSE|b': { x: 9 }, 'INCOME|c': { y: 5 } },
    }
    expect(Object.keys(compactResolverContext(busy, 2).history)).toEqual(['EXPENSE|b', 'INCOME|c'])
  })
})
