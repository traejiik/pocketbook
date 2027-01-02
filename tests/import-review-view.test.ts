import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { AskCard } from '@/components/import/AskCard'
import { dayText } from '@/components/import/amount'
import { ReviewTile } from '@/components/import/ImportReviewSheet'
import { ReadyList } from '@/components/import/ReadyList'
import { ruleExtra } from '@/components/import/RecurringImportReview'
import { SkippedList } from '@/components/import/SkippedList'
import { transactionPayload } from '@/components/import/TransactionImportReview'
import { finish, tooSoon } from '@/components/import/useImportReview'
import { startChoices, type Ask, type ReviewItem } from '@/lib/import/review'
import type { PreviewRow } from '@/lib/import/transactions'

vi.mock('@/server-actions/import', () => ({ commitTransactionImport: vi.fn(), commitRecurringImport: vi.fn() }))
vi.mock('@/server-actions/categories', () => ({ createCategoryFromImport: vi.fn() }))

const CATEGORIES = [
  { id: 'food', name: 'Groceries', color: '#6aa84f', kind: 'EXPENSE' as const },
  { id: 'shop', name: 'Shopping', color: '#d0a03f', kind: 'EXPENSE' as const },
]
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('a card in To sort', () => {
  const card = (ask: Partial<Ask>, extra = {}) => renderToStaticMarkup(createElement(AskCard, {
    ask: { key: 'k', title: 'Decathlon', unknown: null, kind: 'EXPENSE', lines: [2, 3], merchant: null, suggestedCategoryId: null, total: { amount: -30890, currency: 'HUF' }, ...ask },
    noun: 'transaction', categories: CATEGORIES, remember: true, creating: false,
    onRemember: () => {}, onAccept: () => {}, onPick: () => {}, onCreate: () => {}, ...extra,
  }))

  it('a known merchant offers its usual category, another one, and Remember', () => {
    const html = card({ suggestedCategoryId: 'shop', merchant: 'decathlon' })
    expect(plain(html)).toContain('2 transactions, usually Shopping')
    expect(html).toContain('aria-label="File Decathlon under Shopping"')
    expect(html).toContain('aria-label="Another category for Decathlon"')
    expect(plain(html)).toContain('Remember for next time')
    expect(html).toMatch(/role="switch"[^>]*aria-checked="true"|aria-checked="true"[^>]*role="switch"/)
    expect(html).toContain('bg-primary/26')
  })

  it('an unknown name offers to create it, without Remember', () => {
    const html = card({ title: 'Pets', unknown: 'Pets', lines: [4] })
    expect(plain(html)).toContain('New expense category, 1 transaction')
    expect(plain(html)).toContain('Create Pets')
    expect(html).not.toContain('role="switch"')
    expect(plain(card({ title: 'Pets', unknown: 'Pets' }, { creating: true }))).toContain('Creating')
  })

  it('a merchant with no history has one button', () => {
    const html = card({ merchant: 'decathlon' })
    expect(plain(html)).toContain('Choose a category')
    expect(html).not.toContain('bg-primary/26')
    expect(html).not.toContain('grid-cols-2')
  })

  it('with no category of that kind, it says so, and a new one can still be made', () => {
    expect(card({ kind: 'SAVINGS' })).toMatch(/<button[^>]*disabled[^>]*>No savings categories yet/)
    const html = card({ kind: 'SAVINGS', title: 'Ski', unknown: 'Ski' })
    expect(plain(html)).toContain('Create Ski')
    expect(html).not.toContain('Another')
  })

  it('shows what went wrong on the card itself', () => {
    expect(card({ unknown: 'Pets' }, { error: 'That category name is not valid.' })).toMatch(/role="alert"[^>]*>That category name is not valid\./)
  })
})

describe('the Ready list', () => {
  const items = (n: number): ReviewItem[] => Array.from({ length: n }, (_, i) => ({
    line: i + 2, status: 'new', messages: ['No recurring rule named "x"'], kind: 'EXPENSE', type: 'EXPENSE', name: `Shop ${i}`, amount: -1000, currency: 'HUF',
    date: '2026-12-28', categoryId: 'food', unmatchedCategory: null, merchant: 'shop', suggestedCategoryId: null,
  }))
  const list = (rows: ReviewItem[], ticked = rows.length) => renderToStaticMarkup(createElement(ReadyList, {
    items: rows, ticked, choices: startChoices(rows), categories: CATEGORIES, detail: () => ({ when: '28 Dec' }), onChoices: () => {}, onTickAll: () => {},
  }))

  it('every row is one height, with a checkbox and a category list and no sentence', () => {
    const html = list(items(3))
    expect(html.match(/<li class="grid h-\[58px\]/g)).toHaveLength(3)
    expect(html.match(/type="checkbox"/g)).toHaveLength(3)
    expect(html.match(/aria-label="Category for Shop \d, now Groceries"/g)).toHaveLength(3)
    expect(html).not.toContain('No recurring rule')
  })

  it('shows 200 rows and counts them all', () => {
    const html = list(items(450))
    expect(html.match(/type="checkbox"/g)).toHaveLength(200)
    expect(plain(html)).toContain('450 of 450 ticked')
    expect(plain(html)).toContain('Untick all')
    expect(plain(html)).toContain('Show 200 more')
    expect(plain(list(items(210), 5))).toMatch(/5 of 210 ticked.*Tick all.*Show 10 more/)
  })
})

describe('the rest of the sheet', () => {
  it('the tile says how much is ready, or that nothing is new', () => {
    const tile = (ready: number, total: number) => renderToStaticMarkup(createElement(ReviewTile, { ready, total, noun: 'transaction', blocks: ['in', 'ask', 'no'] }))
    expect(plain(tile(8, 9))).toContain('8 of 9 transactions ready')
    expect(plain(tile(0, 0))).toContain('Nothing new in this file')
    expect(tile(8, 9).match(/<span/g)).toHaveLength(3)
  })

  it('a line that cannot be read says which and why', () => {
    const base = { kind: null, type: null, name: '', amount: 0, currency: '', date: '', categoryId: null, unmatchedCategory: null, merchant: '', suggestedCategoryId: null }
    const html = renderToStaticMarkup(createElement(SkippedList, { groups: [{ title: "Can't be read", unreadable: true, items: [{ ...base, line: 11, status: 'error', messages: ['Invalid amount "x"', 'Description is required'] }] }] }))
    expect(plain(html)).toContain('Line 11 Invalid amount &quot;x&quot;. Description is required')
  })

  it('a day from another year shows its year', () => {
    const today = new Date(2027, 0, 2)
    expect(dayText({ date: '2027-01-14' }, today)).toBe('14 Jan')
    expect(dayText({ date: '2026-12-28' }, today)).toBe('28 Dec 2026')
  })

  it('a rule says its billing day, its installments and its past charges', () => {
    const rule = { anchorDay: 14, nextDue: '2027-01-14', hasInstallment: false, installmentPaid: null, installmentTotal: null } as unknown as Parameters<typeof ruleExtra>[0]
    expect(ruleExtra(rule, 4)).toBe('· 4 past')
    expect(ruleExtra(rule, 0)).toBe('· none past')
    expect(ruleExtra({ ...rule, anchorDay: 31, nextDue: '2027-02-28', hasInstallment: true, installmentPaid: 6, installmentTotal: 12 }, 6)).toBe('· day 31 · 6/12 · 6 past')
  })
})

describe('what is decided', () => {
  it('a second tap within 350 ms answers nothing', () => {
    expect([tooSoon(1000, 1349), tooSoon(1000, 1350)]).toEqual([true, false])
  })

  it('a dropped connection becomes a message', async () => {
    expect(await finish(Promise.reject(new TypeError('Failed to fetch')))).toEqual({ error: 'Could not reach Pocketbook. Try again. Anything already imported is skipped.' })
    expect(await finish(Promise.resolve({ error: 'Too many rows' }))).toEqual({ error: 'Too many rows' })
    expect(await finish(Promise.resolve(null))).toBeNull()
  })

  it('sends only the kept rows, and counts an auto-file rule only for its own', () => {
    const row = (line: number, categorySource: string | null) => ({ line, description: `Row ${line}`, categorySource, categoryRuleId: 'r1', messages: [], status: 'new' }) as unknown as PreviewRow
    const choices = { 2: { include: true, categoryId: 'food' }, 3: { include: true, categoryId: 'shop' }, 4: { include: false, categoryId: 'food' } }
    const sent = transactionPayload([row(2, 'rule'), row(3, 'file'), row(4, 'rule')], [2, 3], choices)
    expect(sent.map((r) => [r.description, r.categoryId, r.categoryRuleId])).toEqual([['Row 2', 'food', 'r1'], ['Row 3', 'shop', null]])
    expect(sent[0]).not.toHaveProperty('messages')
  })
})
