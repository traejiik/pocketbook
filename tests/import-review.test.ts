import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  asksOf, blocksOf, file, firstTab, pastChargesText, ruleItem, skippedGroups, startChoices, tickAll, transactionItem,
  type Block, type Choices, type ReviewItem,
} from '@/lib/import/review'
import { plural } from '@/lib/format'
import type { PreviewRow } from '@/lib/import/transactions'
import type { RecurringPreviewRow } from '@/lib/import/recurring'

function item(overrides: Partial<ReviewItem> = {}): ReviewItem {
  return {
    line: 2, status: 'new', messages: [], kind: 'EXPENSE', type: 'EXPENSE', name: 'Shop', amount: -1000, currency: 'HUF', date: '2026-12-28',
    categoryId: null, unmatchedCategory: null, merchant: 'shop', suggestedCategoryId: null, ...overrides,
  }
}
/** A file with so many rows of each sort, and the choices it opens with. */
function rows(n: { filed?: number; unfiled?: number; duplicate?: number }): [ReviewItem[], Choices] {
  const items = [
    ...Array.from({ length: n.filed ?? 0 }, () => ({ categoryId: 'food' })),
    ...Array.from({ length: n.unfiled ?? 0 }, () => ({})),
    ...Array.from({ length: n.duplicate ?? 0 }, () => ({ status: 'duplicate' as const })),
  ].map((o, i) => item({ line: i + 2, ...o }))
  return [items, startChoices(items)]
}
const count = (blocks: Block[]) => blocks.reduce<Partial<Record<Block, number>>>((n, b) => ({ ...n, [b]: (n[b] ?? 0) + 1 }), {})

describe('the cards in To sort', () => {
  const ask = (items: ReviewItem[], noun: 'transaction' | 'rule' = 'transaction') => asksOf(items, startChoices(items), noun)

  it('groups a merchant across rows and an unknown name across merchants', () => {
    const asks = ask([
      item({ line: 2, name: 'Decathlon', merchant: 'decathlon', amount: -23900, suggestedCategoryId: 'shop' }),
      item({ line: 3, name: 'VISA 1234 DECATHLON BP', merchant: 'decathlon', amount: -6990, suggestedCategoryId: 'shop' }),
      item({ line: 4, name: 'Vet visit', merchant: 'vet visit', unmatchedCategory: 'Pets', amount: -18500 }),
      item({ line: 5, name: 'Cat food', merchant: 'cat food', unmatchedCategory: ' pets ', amount: -9900 }),
    ])
    expect(asks.map(({ title, unknown, lines, merchant }) => ({ title, unknown, lines, merchant }))).toEqual([
      { title: 'Decathlon', unknown: null, lines: [2, 3], merchant: 'decathlon' },
      { title: 'Pets', unknown: 'Pets', lines: [4, 5], merchant: null },
    ])
    expect(asks[0]).toMatchObject({ suggestedCategoryId: 'shop', total: { amount: -30890, currency: 'HUF' } })
  })

  it('adds up cents without a rounding tail', () => {
    expect(ask([item({ amount: -0.1, currency: 'EUR' }), item({ line: 3, amount: -0.2, currency: 'EUR' })])[0].total).toEqual({ amount: -0.3, currency: 'EUR' })
  })

  it('keeps the same name apart by kind', () => {
    const asks = ask([item({ unmatchedCategory: 'Refunds' }), item({ line: 3, unmatchedCategory: 'Refunds', kind: 'INCOME', type: 'INCOME' })])
    expect(asks.map((a) => a.kind)).toEqual(['EXPENSE', 'INCOME'])
  })

  it('a row whose description has no merchant goes by its description', () => {
    const asks = ask([item({ name: '1234', merchant: '' }), item({ line: 3, name: '5678', merchant: '' }), item({ line: 4, name: '1234', merchant: '' })])
    expect(asks.map(({ title, lines, merchant }) => ({ title, lines, merchant }))).toEqual([
      { title: '1234', lines: [2, 4], merchant: null },
      { title: '5678', lines: [3], merchant: null },
    ])
  })

  it('asks about rules without a category one by one', () => {
    const asks = ask([item({ name: 'Rent', merchant: '' }), item({ line: 3, name: 'Netflix', merchant: '' })], 'rule')
    expect(asks.map(({ title, lines }) => [title, lines])).toEqual([['Rent', [2]], ['Netflix', [3]]])
    expect(asks[0].total).toEqual({ amount: -1000, currency: 'HUF' })
  })

  it.each([
    ['two currencies', [{ currency: 'HUF' }, { currency: 'EUR' }], 'transaction'],
    ['a deposit and a withdrawal', [{ kind: 'SAVINGS', type: 'SAVINGS' }, { kind: 'SAVINGS', type: 'WITHDRAWAL' }], 'transaction'],
    ['two rules under one unknown name', [{ unmatchedCategory: 'Pets' }, { unmatchedCategory: 'Pets' }], 'rule'],
  ] as [string, Partial<ReviewItem>[], 'transaction' | 'rule'][])('gives no total for %s', (_name, parts, noun) => {
    const asks = ask(parts.map((p, i) => item({ line: i + 2, ...p })), noun)
    expect(asks).toHaveLength(1)
    expect(asks[0].total).toBeNull()
  })

  it('leaves out what has a category, and what is skipped', () => {
    expect(ask([item({ categoryId: 'food' }), item({ line: 3, status: 'duplicate' }), item({ line: 4, status: 'error', kind: null })])).toEqual([])
  })
})

describe('the blocks in the tile', () => {
  it('draws one block per row, skipped ones last', () => {
    const items = [
      item({ line: 2, categoryId: 'food' }), item({ line: 3, status: 'error' }), item({ line: 4 }),
      item({ line: 5, categoryId: 'food' }), item({ line: 6, status: 'duplicate' }),
    ]
    const choices = { ...startChoices(items), 5: { include: false, categoryId: 'food' } }
    expect(blocksOf(items, choices)).toEqual(['in', 'ask', 'off', 'no', 'no'])
  })

  it('shares out 24 blocks for a long file and never hides a row still to sort', () => {
    expect(count(blocksOf(...rows({ filed: 99, unfiled: 1 })))).toEqual({ in: 23, ask: 1 })
    expect(count(blocksOf(...rows({ filed: 4800, duplicate: 200 })))).toEqual({ in: 22, no: 2 })
    expect(blocksOf(...rows({ filed: 24 }))).toHaveLength(24)
    expect(blocksOf(...rows({ filed: 25 }))).toHaveLength(24)
    expect(blocksOf([], {})).toEqual([])
  })
})

describe('tabs, ticks and what was skipped', () => {
  it.each([
    [{ sort: 1, ready: 9, skipped: 2 }, 'sort'],
    [{ sort: 0, ready: 9, skipped: 2 }, 'ready'],
    [{ sort: 0, ready: 0, skipped: 2 }, 'skipped'],
  ])('%j opens on %s', (counts, tab) => expect(firstTab(counts)).toBe(tab))

  it('groups what was skipped by reason, unreadable lines last', () => {
    const groups = skippedGroups([
      item({ line: 2, status: 'error', messages: ['Invalid amount "x"'] }),
      item({ line: 3, status: 'duplicate', messages: ['Already in Pocketbook', 'No category in the file'] }),
      item({ line: 4, status: 'duplicate', messages: ['Repeats an earlier row in this file'] }),
      item({ line: 5, status: 'duplicate', messages: ['Already in Pocketbook'] }),
      item({ line: 6 }),
    ])
    expect(groups.map((g) => [g.title, g.unreadable, g.items.map((i) => i.line)])).toEqual([
      ['Already in Pocketbook', false, [3, 5]],
      ['Repeats an earlier row in this file', false, [4]],
      ["Can't be read", true, [2]],
    ])
  })

  it('ticking all leaves rows without a category alone', () => {
    const choices: Choices = { 2: { include: false, categoryId: 'food' }, 3: { include: false, categoryId: null } }
    expect(tickAll(choices, true)).toEqual({ 2: { include: true, categoryId: 'food' }, 3: { include: false, categoryId: null } })
    expect(tickAll(tickAll(choices, true), false)).toEqual(choices)
  })

  it('filing a card ticks its rows and nothing else', () => {
    const items = [item(), item({ line: 3 }), item({ line: 4 })]
    expect(file(startChoices(items), [2, 4], 'food')).toEqual({
      2: { include: true, categoryId: 'food' }, 3: { include: false, categoryId: null }, 4: { include: true, categoryId: 'food' },
    })
  })

  it('counts in words', () => {
    expect([plural(1, 'rule'), plural(2, 'rule'), plural(0, 'rule')]).toEqual(['1 rule', '2 rules', '0 rules'])
  })
})

describe('past charges', () => {
  it.each([
    [['2026-10-14', '2026-09-14'], true, 'Adds 2 charges, from 14 Sept 2026'],
    [['2026-09-14'], true, 'Adds 1 charge, from 14 Sept 2026'],
    [['2026-07-15', '2026-08-15'], false, 'Only the 2 already paid on installments'],
    [[], true, 'Starts from the next due date'],
    [[], false, 'Starts from the next due date'],
  ])('%j with the switch %s', (charges, on, text) => expect(pastChargesText(charges, on)).toBe(text))
})

describe('rows from the importers', () => {
  it('a withdrawal is sorted into savings', () => {
    const row = { line: 2, status: 'new', messages: [], type: 'WITHDRAWAL', description: 'Flights', date: '2026-12-01', amount: 100, currency: 'EUR', merchant: 'flights', categoryId: null, unmatchedCategory: null, suggestedCategoryId: 'em' } as unknown as PreviewRow
    expect(transactionItem(row)).toMatchObject({ kind: 'SAVINGS', type: 'WITHDRAWAL', name: 'Flights', amount: 100, merchant: 'flights', suggestedCategoryId: 'em' })
  })

  it('a rule shows the sign its kind gives it, and has nothing to remember', () => {
    const rule = (kind: string) => ({ line: 2, status: 'new', messages: [], unmatchedCategory: null, backfill: null, rule: { name: 'Rent', amount: 900, currency: 'EUR', kind, nextDue: '2027-01-14', categoryId: null } }) as unknown as RecurringPreviewRow
    expect(ruleItem(rule('EXPENSE'))).toMatchObject({ name: 'Rent', amount: -900, merchant: '', suggestedCategoryId: null, date: '2027-01-14' })
    expect(ruleItem(rule('INCOME')).amount).toBe(900)
    expect(ruleItem({ ...rule('INCOME'), status: 'error', rule: null })).toMatchObject({ kind: null, name: '' })
  })

  it('reaches no server code', () => {
    const plain = [...readFileSync('lib/import/review.ts', 'utf8').matchAll(/^import (?!type).* from '(.+)'/gm)].map((m) => m[1])
    expect(plain.filter((path) => !['@/lib/format', '@/lib/transactions/type'].includes(path))).toEqual([])
  })
})
