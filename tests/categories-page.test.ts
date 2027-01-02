import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { category, did } from './fixtures/categories-board'

vi.mock('@/server-actions/categories', () => ({ deleteCategory: vi.fn(), upsertCategory: vi.fn() }))
vi.mock('@/server-actions/category-rules', () => ({ deleteCategoryRule: vi.fn(), upsertCategoryRule: vi.fn(), applyCategoryRule: vi.fn() }))

import { CategoriesView, toggled } from '@/app/(app)/categories/CategoriesView'
import { CategoryDrawers } from '@/components/categories/CategoryDrawers'
import { CategoryHighlights } from '@/components/categories/CategoryHighlights'
import { FabProvider } from '@/components/providers/fab-context'
import type { CategoryMonth } from '@/lib/aggregations'
import { categoryDrawers, categoryHighlights } from '@/lib/categories/overview'

const plain = (html: string) => html.replaceAll('\u00a0', ' ').replaceAll('&#x27;', "'")
const words = (html: string) => plain(html).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')
const source = (file: string) => readFileSync(file, 'utf8')

const CATEGORIES = [
  category('Rent'), category('Groceries'), category('Salary', 'INCOME'),
  category('Emergency fund', 'SAVINGS'), category('Coin jar', 'SAVINGS', { includeInSavings: false }),
]
const MONTHS = ['2026-10', '2026-11', '2026-12'].flatMap((m) => [
  did('Rent', m, 210_000), did('Groceries', m, 84_000, 6), did('Salary', m, 900_000), did('Emergency fund', m, 150_000), did('Coin jar', m, 1_000),
])
const data = (categories = CATEGORIES, months = MONTHS, today = '2026-12-15') => ({
  categories, drawers: categoryDrawers(categories, months, today.slice(0, 7)), highlights: categoryHighlights(categories, months, today), anchorCurrency: 'HUF',
})
const page = (...args: Parameters<typeof data>) => plain(renderToStaticMarkup(h(FabProvider, null, h(CategoriesView, data(...args)))))
const drawers = (open: CategoryRow['kind'] | null, ...args: Parameters<typeof data>) =>
  plain(renderToStaticMarkup(h(CategoryDrawers, { drawers: data(...args).drawers, open, anchor: 'HUF', onToggle() {}, onEdit() {}, onDelete() {}, onNew() {} })))
const section = (html: string, name: string) => html.match(new RegExp(`<section aria-label="${name}".*?</section>`))![0]
const highlights = (months: CategoryMonth[], today: string, categories = CATEGORIES) =>
  plain(renderToStaticMarkup(h(CategoryHighlights, { highlights: categoryHighlights(categories, months, today), anchor: 'HUF' })))

describe('the drawers', () => {
  it('start with Expenses open, and the others closed and out of reach', () => {
    const html = page()
    expect(section(html, 'Expenses')).toContain('aria-expanded="true"')
    expect(section(html, 'Expenses')).not.toContain('inert=""')
    for (const name of ['Income', 'Savings']) {
      expect(section(html, name)).toContain('aria-expanded="false"')
      expect(section(html, name)).toContain('inert=""')
    }
  })

  it('open one at a time, and the open one closes', () => {
    expect(toggled('EXPENSE', 'INCOME')).toBe('INCOME')
    expect(toggled('INCOME', 'INCOME')).toBeNull()
    expect(toggled(null, 'SAVINGS')).toBe('SAVINGS')
    expect(drawers(null).match(/inert=""/g)).toHaveLength(3)
  })

  it('say what they hold, open and closed', () => {
    const html = page()
    expect(words(section(html, 'Expenses'))).toMatch(/^\|Expenses\|2 categories\|882 000 Ft\|Last 3 months\|/)
    expect(words(section(html, 'Income'))).toMatch(/^\|Income\|2 700 000 Ft\|/)
    expect(words(section(html, 'Savings'))).toMatch(/^\|Savings\|450 000 Ft\|/)
  })

  it('list each category with its count, amount and what it is left out of', () => {
    const html = words(section(drawers('SAVINGS'), 'Savings'))
    expect(html).toContain('|Emergency fund|3 transactions|450 000 Ft|')
    expect(html).toContain('|Coin jar|3 transactions · |Not in savings|3000 Ft|')
    const gifts = words(drawers('EXPENSE', [category('Gifts', 'EXPENSE', { includeInBalance: false })], []))
    expect(gifts).toContain('|Gifts|No transactions · |Not in balance|—|')
    expect(words(drawers('SAVINGS', [category('Jar', 'SAVINGS', { includeInBalance: false, includeInSavings: false })], []))).toContain('|Not in balance or savings|')
    expect(words(drawers('EXPENSE', [category('Rent')], [did('Rent', '2026-12', 5)]))).toContain('|1 transaction|')
  })

  it('show the categories of a closed one: ten and the rest, or three on phones', () => {
    const many = Array.from({ length: 14 }, (_, i) => category(`C${i}`, 'INCOME'))
    const closed = section(drawers('EXPENSE', many, []), 'Income')
    expect(closed).toMatch(/max-md:hidden[^>]*>\+4</)
    expect(closed).toMatch(/md:hidden[^>]*>\+11</)
    expect(section(drawers('EXPENSE', many.slice(0, 4), []), 'Income')).not.toMatch(/>\+\d/)
  })

  it('an empty one says so and can add the first', () => {
    expect(words(drawers('INCOME', [], []))).toMatch(/No income categories yet.*New income category/)
  })

  it('say when a rate is missing', () => {
    const html = drawers('EXPENSE', [category('Rent')], [did('Rent', '2026-12', 1_000, 2, 1)])
    expect(words(html)).toMatch(/1000 Ft\|1 without FX\|/)
    expect(words(html)).toContain('|2 transactions · |1 without FX|')
  })

  it('below zero uses a real minus', () => {
    expect(words(drawers(null, [category('Travel', 'SAVINGS')], [did('Travel', '2026-12', -20_000)]))).toContain('|Savings|−20 000 Ft|')
  })

  it('go sideways only from 1241px, and nothing measures the screen', () => {
    const file = source('components/categories/CategoryDrawers.tsx')
    expect(file).toContain('wide:flex-row')
    expect(file).not.toMatch(/desk:flex-row|min-\[1025px\]|innerWidth|matchMedia|useIsMobile/)
  })
})

it('Add makes a category of the open type, or an expense category', () => {
  const view = source('app/(app)/categories/CategoriesView.tsx')
  expect(view).toContain("openForm(open ?? 'EXPENSE')")
  expect(view).toContain('registerFabAction(openNew)')
})

describe('the highlights', () => {
  const shopping = ['2026-09', '2026-10', '2026-11'].map((m) => did('Groceries', m, [20_000, 20_000, 20_000], 3))

  it('say what is used most, with dots up to 36', () => {
    const html = highlights([did('Groceries', '2026-12', 5, 120)], '2026-12-15')
    expect(words(html)).toContain('|Most Used|G|Groceries|120 times|')
    expect(html.match(/data-dot/g)).toHaveLength(36)
  })

  it.each([
    ['2027-01-05', 'More than usual in December', '+29 000 Ft', 'Usually 60 000 Ft, this time 89 000 Ft'],
    ['2026-12-11', 'More than usual by 10 December', '+29 000 Ft', 'Usually 20 000 Ft, this time 49 000 Ft'],
    ['2026-12-21', 'More than usual by 20 December', '+29 000 Ft', 'Usually 40 000 Ft, this time 69 000 Ft'],
  ])('on %s: %s', (today, title, by, label) => {
    const html = highlights([...shopping, did('Groceries', '2026-12', [49_000, 20_000, 20_000], 3)], today)
    expect(words(html)).toContain(`|${title}|G|Groceries|${by}|`)
    expect(html).toContain(`aria-label="${label}"`)
  })

  it('say when it is less', () => {
    expect(words(highlights(shopping, '2026-12-12'))).toContain('|Less than usual by 10 December|G|Groceries|−20 000 Ft|')
  })

  it('say what costs the same', () => {
    const months = ['2026-09', '2026-10', '2026-11'].flatMap((m, i) => [did('Rent', m, 210_000), did('Groceries', m, [45_200, 46_800, 47_700][i])])
    expect(words(highlights(months, '2026-12-15'))).toMatch(/\|Unchanged Every Month\|R\|Rent\|210 000 Ft\|G\|Groceries\|≈ 46 567 Ft\|/)
  })

  it('are gone when nothing stands out', () => {
    expect(highlights([], '2026-12-15')).toBe('')
    expect(page([], [])).not.toContain('Highlights')
  })
})
