import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/categories', () => ({ deleteCategory: vi.fn(), upsertCategory: vi.fn() }))
vi.mock('@/server-actions/category-rules', () => ({ deleteCategoryRule: vi.fn(), upsertCategoryRule: vi.fn(), applyCategoryRule: vi.fn() }))
vi.mock('@/components/providers/sheet-context', () => ({ useTransactionSheet: () => ({ openNewOfType() {}, openEdit() {} }) }))

import { SavingsView } from '@/components/savings/SavingsView'
import { buildSavingsSummary } from '@/lib/savings/summary'
import type { SavingsMovement } from '@/lib/savings/year'

const THIS = '2026-12'
type Pot = { id: string; name: string; color: string; includeInSavings: boolean }
const pot = (name: string, includeInSavings = true): Pot => ({ id: name, name, color: '#5fb3a1', includeInSavings })
const move = (date: string, categoryId: string, anchorAmount: number | null, type: SavingsMovement['type'] = 'SAVINGS'): SavingsMovement =>
  ({ id: date + categoryId, date, categoryId, anchorAmount, type, description: 'Transfer', note: null, amount: anchorAmount ?? 1, currency: anchorAmount === null ? 'USD' : 'HUF', original: null })
const POTS = [pot('Emergency fund'), pot('Travel'), pot('Coin jar', false)]
const ROWS = [
  move('2026-12-20', 'Coin jar', 500),
  move('2026-12-02', 'Emergency fund', 100_000),
  move('2026-06-10', 'Travel', 300_000, 'WITHDRAWAL'),
  move('2026-05-10', 'Travel', 400_000),
]

/** Figures hold no-break spaces. */
const plain = (html: string) => html.replaceAll('\u00a0', ' ').replaceAll('&#x27;', "'")
const words = (html: string) => plain(html).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')
function render(pots = POTS, rows = ROWS, anchor = 'HUF') {
  const groups = rows.map((m) => ({ month: m.date.slice(0, 7), categoryId: m.categoryId, type: m.type, amount: m.anchorAmount, n: 1 }))
  const summary = buildSavingsSummary(groups, pots, THIS, anchor)
  return plain(renderToStaticMarkup(h(SavingsView, { summary, movements: rows, categories: [], todayMonth: THIS, anchorCurrency: anchor })))
}
const source = (file: string) => readFileSync(file, 'utf8')
/** The opening tag and content of the button whose label or text starts like this. */
const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}[^"]*"[^>]*>.*?</button>`))?.[0] ?? ''

describe('the blue tile', () => {
  it('says the total and what this month did', () => {
    expect(words(render())).toMatch(/Total saved\|200 000\| Ft\|\+100 000 Ft this month\|/)
  })
  it('has a button for each month, with its change and total', () => {
    const html = render()
    expect(html).toContain('aria-label="June, −300 000 Ft, 100 000 Ft after"')
    expect(html).toContain('aria-label="September, no change, 100 000 Ft after"')
    expect(button(html, 'December, \\+100 000 Ft')).toContain('aria-pressed="true"')
    expect(button(html, 'June')).toContain('aria-pressed="false"')
  })
  it('cannot withdraw from empty pots', () => {
    const withdraw = (html: string) => html.match(/<button[^>]*>(?:<svg.*?<\/svg>)?Withdraw/)![0]
    expect(withdraw(render())).not.toMatch(/disabled=""/)
    expect(withdraw(render(POTS, []))).toMatch(/disabled=""/)
  })
})

describe('the pots', () => {
  it('give their balance, share and month, and none is chosen', () => {
    const emergency = button(render(), 'Emergency fund')
    expect(emergency).toContain('aria-pressed="false"')
    expect(words(emergency)).toBe('|Emergency fund|50%|100 000 Ft|+100 000 Ft this month|')
  })
  it('a jar is not in savings, so it has no share', () => {
    expect(words(button(render(), 'Coin jar'))).toBe('|Coin jar|500 Ft|Not in savings|')
  })
  it('five fold on phones only', () => {
    const five = [...'ABCDE'].map((n) => pot(n))
    const html = render(five, five.map((p, i) => move('2026-12-01', p.id, 1000 * (i + 1))))
    expect(html).toMatch(/<li[^>]*md:hidden[^>]*><button[^>]*aria-expanded="false"[^>]*aria-label="2 more: B, A"/)
    expect(html.match(/max-md:hidden[^>]*><button[^>]*aria-label="[AB], /g)).toHaveLength(2)
    expect(render(five.slice(0, 4), [])).not.toContain(' more:')
  })
  it('below zero is red, with a real minus', () => {
    expect(button(render(POTS, [ROWS[2]]), 'Travel')).toMatch(/text-expense[^>]*>−300 000 Ft/)
  })
})

describe('the table', () => {
  it('opens this month', () => {
    const html = render()
    expect(html).toMatch(/aria-expanded="true"[^>]*>.*?December 2026/)
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1)
    expect(html).toContain('aria-label="Edit deposit: 02 Dec 2026, Transfer, Emergency fund"')
  })
  it('lists only months with something in them', () => {
    expect(render()).not.toContain('September 2026')
  })
  it('filters by pot, unless there is only one', () => {
    expect(words(render())).toContain('History|Total savings|Emergency fund|Travel|Coin jar|')
    expect(render([POTS[0]], [ROWS[1]])).not.toContain('Filter by pot')
    expect(words(render([POTS[2], pot('Gifts', false)], [ROWS[0]]))).toContain('|All pots|500| Ft|')
  })
})

describe('around the page', () => {
  it('says how many rows have no rate', () => {
    expect(render(POTS, [...ROWS, move('2026-12-21', 'Travel', null)])).toContain('1 savings entry has no exchange rate to HUF and is left out of these totals.')
  })
  it('with no pots, offers one here', () => {
    const html = render([], [])
    expect(html).toContain('No savings pots yet')
    expect(html).toContain('New pot')
    expect(html).not.toContain('href="/categories"')
  })
  it('keeps cents in euros', () => {
    expect(words(render(POTS, [move('2026-12-02', 'Travel', 1234.5)], 'EUR'))).toMatch(/Total saved\|€1234\.50\|\+€1234\.50 this month/)
  })
  it('New pot opens the category sheet on Savings', () => {
    expect(source('components/savings/SavingsView.tsx')).toMatch(/kind: 'SAVINGS', category: null/)
  })
})
