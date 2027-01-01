import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { SerializedTx } from '@/components/transactions/TransactionsView'

// The export button pulls in a Server Action (and Prisma); the markup doesn't need it.
vi.mock('@/server-actions/export', () => ({ exportTransactionsCsv: vi.fn() }))

const { StatementTop } = await import('@/components/transactions/StatementTop')
const { LedgerToolbar, FilterChips } = await import('@/components/transactions/LedgerToolbar')
const { CategoryList } = await import('@/components/transactions/CategoryList')
const { LedgerTable } = await import('@/components/transactions/LedgerTable')
const { LedgerList } = await import('@/components/transactions/LedgerList')
const { LedgerEmpty } = await import('@/components/transactions/LedgerEmpty')
const { PaginationControls } = await import('@/components/ui/pagination')

const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8')
const noop = () => {}
/** Markup with its tags out and its spaces plain, as a reader sees it. */
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/[\u00a0\u202f]/g, ' ')
const plain = (html: string) => html.replace(/[\u00a0\u202f]/g, ' ')

function top(over: Partial<Parameters<typeof StatementTop>[0]> = {}) {
  const props: Parameters<typeof StatementTop>[0] = {
    monthName: 'December', monthKey: '2026-12', isCurrentMonth: true, onPrev: noop, onNext: noop,
    heading: { label: 'Net', trend: 'Net Trend' }, total: 298393, missing: 0, count: 27, savings: false,
    steps: [800000, -10500, 298393], length: 31, anchor: 'HUF', ...over,
  }
  return plain(renderToStaticMarkup(createElement(StatementTop, props)))
}

describe('StatementTop', () => {
  it('is the page’s blue top, with the sign in its own colour', () => {
    expect(top()).toContain('data-top="blue"')
    expect(top()).toMatch(/var\(--top-blue-pos\)[^>]*>\+</)
    expect(top({ total: -4500, steps: [-4500] })).toMatch(/var\(--top-blue-neg\)[^>]*>−</)
  })

  it('shows no sign on zero, nor on money put aside', () => {
    expect(top({ total: 0, steps: [0] })).not.toContain('--top-blue-')
    expect(top({ total: 20000, steps: [20000], savings: true })).not.toContain('--top-blue-')
    expect(top({ total: -20000, steps: [-20000], savings: true })).toContain('--top-blue-neg')
  })

  it('counts the rows, and the ones left out for want of a rate', () => {
    expect(text(top())).toContain('27 transactions')
    expect(text(top({ count: 1 }))).toMatch(/1 transaction(?!s)/)
    expect(text(top({ missing: 1 }))).toContain('27 transactions · 1 without a rate')
  })

  it('puts the figure and the trend on the same three lines', () => {
    const html = top()
    const cell = (pattern: RegExp) => html.match(pattern)?.[1] ?? ''
    expect(cell(/<div class="([^"]*)">Net<\/div>/)).toContain('row-start-2')
    expect(cell(/<div class="([^"]*)">Net Trend<\/div>/)).toContain('row-start-2')
    // The chart has no text, so its baseline is its bottom edge, and the figure's digits stand on it.
    expect(html.match(/<div class="[^"]*row-start-3[^"]*self-baseline[^"]*"/g)).toHaveLength(2)
    expect(html.match(/<div class="[^"]*row-start-4[^"]*"/g)).toHaveLength(2)
  })

  it('tells the trend in words', () => {
    expect(top()).toContain(
      'role="img" aria-label="Net through December, ending at +298 393 Ft. Highest +800 000 Ft, lowest −10 500 Ft."',
    )
  })

  it('puts the plus in front of a symbol too', () => {
    expect(text(top({ anchor: 'EUR', total: 12.5, steps: [12.5] }))).toContain('+€12.50')
  })

  it('cannot go past the current month', () => {
    const next = (html: string) => html.slice(html.lastIndexOf('<button', html.indexOf('aria-label="Next month"')))
    expect(next(top())).toMatch(/^<button[^>]*disabled=""/)
    expect(next(top({ isCurrentMonth: false }))).not.toMatch(/^<button[^>]*disabled=""/)
  })
})

describe('LedgerToolbar', () => {
  const bar = renderToStaticMarkup(createElement(LedgerToolbar, {
    type: 'EXPENSE', onType: noop, month: '2026-12', searchButton: createElement('button', { 'aria-label': 'Search transactions' }),
  }))

  it('offers the four types, and Export from tablets up', () => {
    for (const label of ['All', 'Income', 'Expenses', 'Savings']) expect(bar).toContain(`>${label}</button>`)
    expect(bar).toMatch(/aria-pressed="true"[^>]*>Expenses</)
    expect(bar).toMatch(/max-md:hidden[^>]*>.*Export/)
    expect(source('components/shell/Header.tsx')).not.toContain('ExportTransactions')
  })

  it('names the filters whose own control is out of sight, and drops them', () => {
    const chips = renderToStaticMarkup(createElement(FilterChips, {
      category: 'Groceries', onClearCategory: noop, query: 'spar', onClearQuery: noop,
    }))
    expect(chips).toMatch(/aria-label="Remove filter: Groceries"[^>]*wide:hidden/)
    expect(chips).toMatch(/aria-label="Remove filter: “spar”"[^>]*desk:hidden/)
    expect(renderToStaticMarkup(createElement(FilterChips, {
      category: null, onClearCategory: noop, query: ' ', onClearQuery: noop,
    }))).toBe('')
  })
})

describe('CategoryList', () => {
  const html = plain(renderToStaticMarkup(createElement(CategoryList, {
    categories: [{ id: 'rent', name: 'Rent', color: '#FF6B6B', value: 210000 }, { id: 'food', name: 'Groceries', color: '#FF8A65', value: 48200 }],
    chosen: 'food', onChoose: noop, anchor: 'HUF', className: 'hidden wide:block',
  })))

  it('leads with everything spent, then most first', () => {
    const words = text(html)
    expect(words).toContain('All categories258 200 Ft')
    expect(words.indexOf('All categories')).toBeLessThan(words.indexOf('Rent'))
    expect(words.indexOf('Rent')).toBeLessThan(words.indexOf('Groceries'))
  })

  it('marks the chosen one, and shows on wide windows only', () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Groceries/)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).toContain('hidden wide:block')
  })
})

describe('the ledger', () => {
  const tx = (over: Partial<SerializedTx>) => ({
    id: 'a', date: '2026-12-29', description: 'Spar', amount: -8900, amountAnchor: -8900, currency: 'HUF', type: 'EXPENSE',
    categoryId: 'food', category: { id: 'food', name: 'Groceries', color: '#FF8A65', kind: 'EXPENSE', includeInBalance: true },
    recurringRuleId: null, ...over,
  }) as SerializedTx
  const groups = [
    { date: '2026-12-29', items: [tx({}), tx({ id: 'b', description: 'Shell', needsReview: true, note: 'Trip', recurringRuleId: 'r', source: 'WALLET' })] },
    { date: '2026-12-05', items: [tx({ id: 'c', description: 'London tube', amount: -12.4, amountAnchor: null, currency: 'GBP' })] },
  ]
  const props = { groups, value: (t: SerializedTx) => t.amountAnchor ?? null, anchor: 'HUF', onRow: noop }
  const table = plain(renderToStaticMarkup(createElement(LedgerTable, props)))
  const list = plain(renderToStaticMarkup(createElement(LedgerList, props)))

  it.each([['table', table], ['list', list]])('gives each day one cell in the %s', (_, html) => {
    expect(html.match(/role="group" aria-label="[A-Z][a-z]+ \d+ December"/g)).toEqual([
      'role="group" aria-label="Tuesday 29 December"', 'role="group" aria-label="Saturday 5 December"',
    ])
  })

  it('gives the name room where the category list stands beside it', () => {
    // From 1241 to 1399px the list leaves no width for the converted column: names were 77px.
    expect(table.match(/<span class="([^"]*)">(?:No rate|8900 Ft)/)?.[1]).toContain('desk:max-wide:flex')
    expect(table).toContain('min-[87.5rem]:flex')
    expect(table).not.toMatch(/ desk:flex/)
  })

  it('counts a day’s rows on phones', () => {
    expect(text(list)).toContain('2 items')
    expect(text(list)).toMatch(/1 item(?!s)/)
  })

  it.each([['table', table], ['list', list]])('says a row has no rate in the %s, never a zero', (_, html) => {
    expect(html).toContain('No rate')
    expect(html).not.toMatch(/≈ 0/)
  })

  it.each([['table', table], ['list', list]])('keeps the marks in order in the %s', (_, html) => {
    const row = html.slice(html.indexOf('Shell, Groceries'))
    const at = ['bg-warning', '>Shell<', 'title="Trip"', 'title="Recurring"', 'title="From Apple Pay"'].map((mark) => row.indexOf(mark))
    expect(at.every((i) => i > 0)).toBe(true)
    expect(at).toEqual(at.toSorted((a, b) => a - b))
  })

  it('says why it is empty', () => {
    const empty = (over: object) => text(renderToStaticMarkup(createElement(LedgerEmpty, { monthName: 'December', anyInMonth: true, onShowAll: noop, ...over })))
    expect(empty({})).toBe('No transactions match.Show everything')
    expect(empty({ anyInMonth: false })).toBe('Nothing logged in December yet.')
  })
})

describe('page buttons', () => {
  it('are round arrows around the page number', () => {
    const html = renderToStaticMarkup(createElement(PaginationControls, { page: 1, totalPages: 3, onChange: noop }))
    expect(text(html)).toBe('Page 1 of 3')
    expect(html).toContain('size-11')
    expect(html).toMatch(/<button(?=[^>]*aria-label="Previous page")[^>]*disabled=""/)
  })
})

describe('the page', () => {
  const view = source('components/transactions/TransactionsView.tsx')

  it('has one filtered list for every width and figure', () => {
    // The rows to review, and the one list everything else reads.
    expect(view.match(/\.filter\(/g)).toHaveLength(2)
    expect(view).toContain('ledgerTotal(filtered')
    expect(view).toContain('trendSteps(filtered')
    expect(source('app/(app)/transactions/page.tsx')).not.toContain('getOpeningBalance')
  })
})
