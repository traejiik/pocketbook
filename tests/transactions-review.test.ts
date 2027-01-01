import { readFileSync } from 'node:fs'
import path from 'node:path'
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

  const render = (count: number, active: boolean) => renderToStaticMarkup(createElement(ReviewBar, { ...props, count, active }))
  const words = (html: string) => html.replace(/<[^>]+>/g, '')

  it('says how many need a look and why', () => {
    expect(words(render(3, false))).toBe('3 transactions need a review. The category was guessed or the amount was converted.Review')
    expect(words(render(1, false))).toContain('1 transaction needs a review.')
    expect(render(3, false)).toContain('aria-pressed="false"')
    expect(render(3, false)).not.toContain('Mark all reviewed')
  })

  it('offers Show all and Mark all reviewed once on', () => {
    const on = render(3, true)
    expect(words(on)).toContain('Showing the 3 transactions to review.')
    expect(on).toContain('aria-pressed="true"')
    expect(on).toContain('Mark all reviewed')
    expect(on).toContain('Show all')
  })

  it('sits under the toolbar and above the ledger', () => {
    const view = readFileSync(path.resolve(__dirname, '../components/transactions/TransactionsView.tsx'), 'utf8')
    expect(view.indexOf('<LedgerToolbar')).toBeLessThan(view.indexOf('<ReviewBar'))
    expect(view.indexOf('<ReviewBar')).toBeLessThan(view.indexOf('<LedgerTable'))
  })

  it('clears the other filters when turned on, so the count it names is what shows', () => {
    const view = readFileSync(path.resolve(__dirname, '../components/transactions/TransactionsView.tsx'), 'utf8')
    expect(view).toContain('if (!reviewOnly) showEverything();')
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
