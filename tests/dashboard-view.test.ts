import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardMonth } from '@/lib/dashboard/months'
import type { UpcomingRenewal } from '@/lib/aggregations'
import type { SavingsSummary } from '@/lib/savings/summary'

vi.mock('@/components/providers/sheet-context', () => ({
  useTransactionSheet: () => ({ openNewOfType: vi.fn() }),
}))
vi.mock('@/server-actions/owner-names', () => ({ dismissOwnerNamesPrompt: vi.fn() }))

const { DashboardMonths } = await import('@/components/dashboard/DashboardMonths')
const { UpcomingCard } = await import('@/components/dashboard/UpcomingCard')
const { SpendingBreakdown } = await import('@/components/dashboard/SpendingBreakdown')
const { RecentCard } = await import('@/components/dashboard/RecentCard')
const { SavedStrip } = await import('@/components/dashboard/SavedStrip')
const { InsightsLink } = await import('@/components/dashboard/InsightsLink')
const { NamesNote } = await import('@/components/dashboard/DashboardNotes')

const text = (html: string) => html.replace(/[\u00a0\u202f]/g, ' ')
const words = (html: string) => text(html).replace(/<[^>]+>/g, '')

const KEYS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
function months(last: Partial<DashboardMonth> = {}): DashboardMonth[] {
  return KEYS.map((key) => ({
    key, income: 940_000, expense: 491_607, savings: 150_000, net: 298_393, incomeUsedPct: 68, rows: 27,
    balance: 2_245_908, balanceNet: 298_393, unconvertible: 0,
    categories: [{ categoryId: 'rent', name: 'Rent', color: '#FF6B6B', value: 491_607 }],
    ...(key === '2026-12' ? last : {}),
  }))
}
function render(last?: Partial<DashboardMonth>, anchor = 'HUF', notes?: ReactNode) {
  const props = { months: months(last), anchor, notes, children: 'the rest' }
  return text(renderToStaticMarkup(createElement(DashboardMonths, props)))
}

describe('the month on the Dashboard', () => {
  it('offers six months, with the current one chosen', () => {
    const html = render()
    const buttons = [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>/g)]
    expect(buttons.map((b) => b[1])).toEqual(['false', 'false', 'false', 'false', 'false', 'true'])
    expect(html).toContain('aria-label="December: income 940 000 Ft, expenses 491 607 Ft"')
    expect(html).not.toContain('June:')
  })

  it('shows the balance on green, and on orange below zero', () => {
    expect(render()).toContain('data-top="green"')
    expect(words(render())).toContain('Balance2 245 908 Ft')
    const below = render({ balance: -109_307, balanceNet: -371_607 })
    expect(below).toContain('data-top="orange"')
    expect(words(below)).toContain('−109 307 Ft')
    expect(words(below)).toContain('−371 607 Ft in December')
  })

  it('says the balance is not available without a rate, and keeps the months', () => {
    const html = render({ balance: null })
    expect(html).toContain('Not available')
    expect(html).toContain('The starting balance has no exchange rate.')
    expect(html).toMatch(/<a[^>]*href="\/settings\/money"[^>]*>Add a rate<\/a>/)
    expect(html).toContain('data-top="green"')
    expect(html).toContain('aria-label="December: income')
  })

  it('offers to add an expense in a month without any', () => {
    const html = render({ expense: 0, categories: [] })
    expect(html).toContain('No expenses in December yet')
    expect(html).toContain('Add expense')
  })

  it('has a quiet first day', () => {
    const html = render({ income: 0, expense: 0, savings: 0, net: 0, balanceNet: 0, incomeUsedPct: 0, categories: [], rows: 0 })
    expect(html).toContain('Nothing logged in December yet')
    expect(html).not.toMatch(/NaN|Infinity/)
  })

  it('leaves "yet" out of the empty card of a month that is over', () => {
    const month = { ...months({ expense: 0, categories: [] })[6], key: '2026-11' }
    const html = (past: boolean) => renderToStaticMarkup(createElement(SpendingBreakdown, { month, previous: null, anchor: 'HUF', past }))
    expect(html(true)).toContain('No expenses in November<')
    expect(html(false)).toContain('No expenses in November yet<')
  })

  it('writes the sign in front of the symbol for other currencies', () => {
    expect(words(render({ balance: 120.5, balanceNet: 12.5 }, 'EUR'))).toContain('+€12.50 in December')
  })

  it('says how many rows the figures leave out, only when there are some', () => {
    expect(render()).not.toContain('be converted')
    expect(words(render({ unconvertible: 2 }))).toContain(
      '2 transactions in the ledger couldn&#x27;t be converted to HUF. The totals below leave them out. Add a rate in Settings.')
    expect(words(render({ unconvertible: 1 }))).toContain('1 transaction in the ledger')
    expect(words(render({ unconvertible: 1 }))).toContain('leave it out')
  })

  it('lays the cards out per width', () => {
    expect(render()).toContain('col-span-12 wide:col-span-4')
    expect(render()).toContain('the rest')
  })
})

const renewal = (name: string, daysAway: number, over: object = {}, hufEquivalent: number | null = 10_500) => ({
  daysAway, hufEquivalent,
  rule: {
    id: name, name, amount: 10_500, currency: 'HUF', nextDue: new Date('2027-01-01T00:00:00.000Z'),
    installmentPaid: null, installmentTotal: null, category: { name: 'Transport', color: '#6FB8FF' }, ...over,
  },
}) as unknown as UpcomingRenewal

describe('the cards that do not follow the month', () => {
  it('lists five renewals, four on phones', () => {
    const upcoming = ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => renewal(n, i))
    const html = text(renderToStaticMarkup(createElement(UpcomingCard, { upcoming, anchor: 'HUF' })))
    expect(html.match(/<li/g)).toHaveLength(5)
    expect(html.match(/<li[^>]*hidden md:flex/g)).toHaveLength(1)
    expect(words(html)).toContain('today')
    expect(words(html)).toContain('in 1 day')
    expect(words(html)).not.toContain('in 0 days')
    expect(words(html)).toContain('Next 30 days · ')
  })

  it('shows what a foreign renewal comes to, or nothing when it cannot', () => {
    const card = (huf: number | null) => text(renderToStaticMarkup(createElement(UpcomingCard, {
      upcoming: [renewal('Netflix', 3, { amount: 4.99, currency: 'EUR' }, huf)], anchor: 'HUF',
    })))
    expect(words(card(19_770))).toContain('≈ 19 770 Ft')
    expect(words(card(null))).not.toContain('≈')
  })

  it('marks recent rows that need a review', () => {
    const row = {
      id: 't1', description: 'Spar', date: new Date('2026-12-27T00:00:00.000Z'), type: 'EXPENSE', amount: -14_800, currency: 'HUF',
      originalAmount: null, originalCurrency: null, needsReview: true, category: { name: 'Groceries', color: '#FF8A65' },
    }
    const html = text(renderToStaticMarkup(createElement(RecentCard, { transactions: [row] as never })))
    expect(html).toContain('bg-warning')
    expect(words(html)).toContain('Spar, needs review')
    expect(words(html)).toContain('−14 800 Ft')
  })

  it('shows total savings without jars, and names each pot in the bar', () => {
    const pot = (name: string, share: number, includeInSavings = true) =>
      ({ id: name, name, color: '#3FBF7F', includeInSavings, share, balance: 1, thisMonth: 0, deposited: 1, withdrawn: 0 })
    const savings = { total: 900_000, pots: [pot('Emergency fund', 67), pot('Holiday', 33), pot('Jar', 0, false)] } as unknown as SavingsSummary
    const html = text(renderToStaticMarkup(createElement(SavedStrip, { savings, anchor: 'HUF' })))
    expect(words(html)).toBe('Total saved900 000 Ft')
    expect(html).toContain('aria-label="Emergency fund 67%, Holiday 33%"')
  })

  it('links to Insights with the day of the last one', () => {
    const html = (last: Date | null) => words(renderToStaticMarkup(createElement(InsightsLink, { last })))
    expect(html(new Date('2026-12-01T08:00:00.000Z'))).toBe('InsightsLast one 01 Dec')
    expect(html(null)).toBe('InsightsNone yet')
  })

  it('asks for names until they are set or the note is closed', () => {
    const html = renderToStaticMarkup(createElement(NamesNote))
    expect(words(html)).toContain('Add your name and a name for this app.')
    expect(html).toContain('href="/settings/profile"')
    expect(html).toContain('aria-label="Dismiss"')
  })
})
