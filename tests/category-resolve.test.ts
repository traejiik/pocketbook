import { describe, expect, it } from 'vitest'
import {
  historySuggestion,
  pickRule,
  resolveCategory,
  ruleMatches,
  type ResolverContext,
  type ResolverRule,
} from '@/lib/categorise/resolve'

function rule(over: Partial<ResolverRule> & Pick<ResolverRule, 'id' | 'pattern'>): ResolverRule {
  return { match: 'CONTAINS', categoryId: `cat-${over.id}`, kind: 'EXPENSE', createdAt: '2026-01-01T00:00:00.000Z', ...over }
}

describe('ruleMatches', () => {
  it('respects word boundaries', () => {
    expect(ruleMatches('shell bp', 'bp', 'CONTAINS')).toBe(true)
    expect(ruleMatches('bpost', 'bp', 'CONTAINS')).toBe(false)
    expect(ruleMatches('tesco extra', 'tesco', 'STARTS')).toBe(true)
    expect(ruleMatches('tescoextra', 'tesco', 'STARTS')).toBe(false)
    expect(ruleMatches('tesco extra', 'extra', 'STARTS')).toBe(false)
    expect(ruleMatches('tesco extra', 'tesco', 'EXACT')).toBe(false)
    expect(ruleMatches('tesco', 'tesco', 'EXACT')).toBe(true)
  })

  it('never matches an empty merchant or pattern', () => {
    expect(ruleMatches('', 'lidl', 'CONTAINS')).toBe(false)
    expect(ruleMatches('lidl', '', 'CONTAINS')).toBe(false)
  })
})

describe('pickRule precedence', () => {
  it('prefers exact over starts over contains', () => {
    const rules = [
      rule({ id: 'contains', pattern: 'tesco', match: 'CONTAINS' }),
      rule({ id: 'starts', pattern: 'tesco', match: 'STARTS' }),
      rule({ id: 'exact', pattern: 'tesco', match: 'EXACT' }),
    ]
    expect(pickRule('tesco', 'EXPENSE', rules)?.id).toBe('exact')
    expect(pickRule('tesco extra', 'EXPENSE', rules)?.id).toBe('starts')
  })

  it('prefers the longer pattern, then the newer rule', () => {
    const rules = [
      rule({ id: 'short', pattern: 'tesco' }),
      rule({ id: 'long', pattern: 'tesco extra' }),
    ]
    expect(pickRule('tesco extra', 'EXPENSE', rules)?.id).toBe('long')
    const tie = [
      rule({ id: 'old', pattern: 'wolt', createdAt: '2026-01-01T00:00:00.000Z' }),
      rule({ id: 'new', pattern: 'wolt', createdAt: '2026-06-01T00:00:00.000Z' }),
    ]
    expect(pickRule('wolt', 'EXPENSE', tie)?.id).toBe('new')
  })

  it('only uses rules of the transaction kind', () => {
    const rules = [rule({ id: 'income', pattern: 'acme', kind: 'INCOME' })]
    expect(pickRule('acme', 'EXPENSE', rules)).toBeNull()
    expect(pickRule('acme', 'INCOME', rules)?.id).toBe('income')
  })
})

describe('historySuggestion thresholds', () => {
  const history = (counts: Record<string, number>) => ({ 'EXPENSE|wolt': counts })

  it('needs at least two past transactions', () => {
    expect(historySuggestion('EXPENSE', 'wolt', history({ dining: 1 }))).toBeNull()
  })

  it('suggests at 3 of 4', () => {
    expect(historySuggestion('EXPENSE', 'wolt', history({ dining: 3, groceries: 1 })))
      .toEqual({ source: 'history', categoryId: 'dining', confidence: 0.75 })
  })

  it('stays quiet at 2 of 4', () => {
    expect(historySuggestion('EXPENSE', 'wolt', history({ dining: 2, groceries: 2 }))).toBeNull()
  })

  it('is per type', () => {
    expect(historySuggestion('INCOME', 'wolt', history({ dining: 5 }))).toBeNull()
  })
})

describe('resolveCategory', () => {
  const ctx: ResolverContext = {
    rules: [
      rule({ id: 'lidl', pattern: 'lidl', categoryId: 'groceries' }),
      rule({ id: 'pot', pattern: 'holiday', categoryId: 'holiday-pot', kind: 'SAVINGS' }),
    ],
    history: { 'EXPENSE|lidl': { dining: 9 }, 'EXPENSE|wolt': { dining: 4 } },
  }

  it('normalises the description before matching', () => {
    expect(resolveCategory('VISA 1234 LIDL MAGYARORSZAG BP', 'EXPENSE', ctx))
      .toMatchObject({ source: 'rule', categoryId: 'groceries', ruleId: 'lidl', pattern: 'lidl' })
  })

  it('lets a rule beat history', () => {
    expect(resolveCategory('Lidl', 'EXPENSE', ctx)?.categoryId).toBe('groceries')
  })

  it('falls back to history when no rule matches', () => {
    expect(resolveCategory('Wolt*Budapest', 'EXPENSE', ctx)).toEqual({ source: 'history', categoryId: 'dining', confidence: 1 })
  })

  it('files savings deposits and withdrawals with savings rules', () => {
    expect(resolveCategory('Holiday', 'SAVINGS', ctx)?.categoryId).toBe('holiday-pot')
    expect(resolveCategory('Holiday', 'WITHDRAWAL', ctx)?.categoryId).toBe('holiday-pot')
    expect(resolveCategory('Holiday', 'EXPENSE', ctx)).toBeNull()
  })

  it('returns null when the description has no merchant', () => {
    expect(resolveCategory('VISA 1234', 'EXPENSE', ctx)).toBeNull()
  })
})
