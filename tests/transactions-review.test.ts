import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SerializedTx } from '@/components/transactions/TransactionsView'

const authMock = vi.fn()
const updateMany = vi.fn()
const revalidatePath = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { transaction: { updateMany } } }))
vi.mock('@/server-actions/export', () => ({ exportTransactionsCsv: vi.fn() }))

const { ReviewBar } = await import('@/components/transactions/ReviewBar')
const { matchesReviewFilter, rowLabelFor } = await import('@/components/transactions/rows')
const { TransactionSearchFrame } = await import('@/components/transactions/MobileTransactions')
const { ruleOfferFor } = await import('@/lib/categorise/sheet')

const lidl = {
  id: 'tx-1', date: '2026-12-06', description: 'LIDL', amount: -3490, amountAnchor: -3490, currency: 'HUF',
  type: 'EXPENSE', categoryId: 'uncat', category: { id: 'uncat', name: 'Uncategorised', color: '#8E97A8', kind: 'EXPENSE' },
  recurringRuleId: null, source: 'WALLET', needsReview: true,
} as SerializedTx

beforeEach(() => {
  vi.clearAllMocks()
  authMock.mockResolvedValue({ user: { id: 'owner' } })
})

describe('markReviewed', () => {
  it('clears only rows still under review and reports how many changed', async () => {
    updateMany.mockResolvedValue({ count: 2 })
    const { markReviewed } = await import('@/server-actions/transactions')
    expect(await markReviewed(['a', 'b', 'c'])).toEqual({ ok: true, count: 2 })
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b', 'c'] }, needsReview: true },
      data: { needsReview: false },
    })
    expect(revalidatePath).toHaveBeenCalledWith('/transactions')
  })

  it('refuses an empty list without writing', async () => {
    const { markReviewed } = await import('@/server-actions/transactions')
    expect(await markReviewed([])).toEqual({ error: 'Nothing to mark.' })
    expect(updateMany).not.toHaveBeenCalled()
  })
})

describe('review filter and labels', () => {
  it('keeps every row when off and only rows under review when on', () => {
    expect(matchesReviewFilter({ needsReview: false }, false)).toBe(true)
    expect(matchesReviewFilter({ needsReview: false }, true)).toBe(false)
    expect(matchesReviewFilter({}, true)).toBe(false)
    expect(matchesReviewFilter({ needsReview: true }, true)).toBe(true)
  })

  it('says a row needs review in its accessible name', () => {
    expect(rowLabelFor(lidl)).toMatch(/, needs review$/)
    expect(rowLabelFor({ ...lidl, needsReview: false })).not.toMatch(/needs review/)
  })
})

describe('ReviewBar', () => {
  const props = { onToggle: () => {}, onMarkAll: () => {} }

  it('renders nothing when the month has nothing to review', () => {
    expect(renderToStaticMarkup(createElement(ReviewBar, { ...props, count: 0, active: false }))).toBe('')
  })

  it('offers Review, then Show all and Mark all reviewed once on', () => {
    const off = renderToStaticMarkup(createElement(ReviewBar, { ...props, count: 3, active: false }))
    expect(off).toContain('3 to review')
    expect(off).toContain('aria-pressed="false"')
    expect(off).toContain('>Review<')
    expect(off).not.toContain('Mark all reviewed')

    const on = renderToStaticMarkup(createElement(ReviewBar, { ...props, count: 3, active: true }))
    expect(on).toContain('aria-pressed="true"')
    expect(on).toContain('Show all')
    expect(on).toContain('Mark all reviewed')
  })

  it('sits under the controls row of the search frame', () => {
    const html = renderToStaticMarkup(createElement(TransactionSearchFrame, {
      q: '', setSearch: () => {}, searchGroups: [], searchCount: 0, toHuf: () => 0, anchorCurrency: 'HUF',
      monthLabel: 'December 2026', onRowClick: () => {}, closedControls: () => createElement('span', null, 'controls'),
      ledger: createElement('span', null, 'ledger'),
      afterControls: createElement(ReviewBar, { ...props, count: 1, active: false }),
    }))
    expect(html.indexOf('controls')).toBeLessThan(html.indexOf('1 to review'))
    expect(html.indexOf('1 to review')).toBeLessThan(html.indexOf('ledger'))
  })
})

describe('reviewing an Uncategorised payment', () => {
  it('offers to always file the merchant where the edit put it', () => {
    const offer = ruleOfferFor(
      { categoryId: 'uncat' },
      { description: 'LIDL Budapest', type: 'EXPENSE', categoryId: 'groceries' },
      { rules: [], history: {} },
    )
    expect(offer).toEqual({ merchant: 'lidl', categoryId: 'groceries' })
  })
})
