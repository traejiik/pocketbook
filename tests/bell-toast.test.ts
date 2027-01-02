import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/bell', () => ({}))

import { NoticeAmount, NoticeMark, NoticeTitle } from '@/components/bell/notice-parts'
import { noticeTitle, toastTime } from '@/lib/bell/text'
import type { Notice } from '@/lib/bell/types'

const source = (path: string) => readFileSync(path, 'utf8')
const base: Notice = { id: 'a', kind: 'ADDED', title: 'Spar', detail: null, place: null, amount: null, category: null, read: false, at: '2027-01-02T12:00:00.000Z' }
const amount = (value: number, currency: 'HUF' | 'EUR', type: 'INCOME' | 'EXPENSE' | 'SAVINGS' | 'WITHDRAWAL', quiet = false) =>
  renderToStaticMarkup(createElement(NoticeAmount, { notice: { ...base, amount: { value, currency, type } }, quiet }))
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s/g, ' ')

describe('the amount', () => {
  it('has the sign and colour of its type', () => {
    expect(text(amount(15600, 'HUF', 'EXPENSE'))).toBe('−15 600 Ft')
    expect(text(amount(920000, 'HUF', 'INCOME'))).toBe('+920 000 Ft')
    expect(text(amount(4.99, 'EUR', 'EXPENSE'))).toBe('−€4.99')
    expect(amount(15600, 'HUF', 'EXPENSE')).toMatch(/class="[^"]*tabular[^"]*text-expense/)
  })
  it('has no sign for a pot, because the line beside it says in or out', () => {
    expect(text(amount(40000, 'HUF', 'SAVINGS'))).toBe('40 000 Ft')
    expect(text(amount(40000, 'HUF', 'WITHDRAWAL'))).toBe('40 000 Ft')
  })
  it('loses its colour once read', () => {
    expect(amount(15600, 'HUF', 'EXPENSE', true)).not.toContain('text-expense')
  })
})

describe('a question', () => {
  const question: Notice = { ...base, kind: 'QUESTION', category: { id: 'c', name: 'Groceries', color: '#FF8A65' } }
  it('names the merchant and the category', () => {
    const title = renderToStaticMarkup(createElement(NoticeTitle, { notice: question }))
    expect(text(title)).toBe('File “Spar” under Groceries?')
    expect(title).toMatch(/<span style="color:#[0-9a-f]{6}">Groceries<\/span>\?$/i)
    expect(noticeTitle(question)).toBe('File “Spar” under Groceries?')
    expect(noticeTitle(base)).toBe('Spar')
  })
})

it('marks each kind in its own colour, and none once read', () => {
  const mark = (kind: Notice['kind'], quiet = false) => renderToStaticMarkup(createElement(NoticeMark, { notice: { ...base, kind }, quiet }))
  expect(mark('DONE')).toContain('text-income')
  expect(mark('QUESTION')).toContain('text-primary')
  expect(mark('ERROR')).toContain('text-destructive')
  expect(mark('ERROR', true)).not.toContain('text-destructive')
  expect(renderToStaticMarkup(createElement(NoticeMark, { notice: { ...base, category: { id: null, name: 'Dining out', color: '#FF8A65' } } }))).toMatch(/255, 138, 101, 0\.18[\s\S]*DO/)
})

it('stays longer when there is more to read or to answer', () => {
  expect([toastTime('ADDED'), toastTime('DONE'), toastTime('QUESTION'), toastTime('ERROR')]).toEqual([3000, 3000, 10000, 8000])
})

describe('the toast', () => {
  const toast = source('components/bell/BellToast.tsx')
  const provider = source('components/providers/notifications-context.tsx')
  it('is swiped away to the left only', () => {
    expect(toast).toContain('swipeDirection="left"')
  })
  it('has a Close button at every width, and answers in its place on a question', () => {
    expect(toast).toMatch(/aria-label="Close"/)
    expect(toast).toMatch(/max-md:not-focus-visible:sr-only/)
    expect(toast).toMatch(/asks \? [\s\S]*<QuestionAnswers/)
  })
  it('sits above an open sheet', () => {
    expect(source('components/ui/sheet.tsx')).toContain('z-50')
    expect(toast).toContain('z-[60]')
  })
  it('tells a screen reader about an error at once', () => {
    expect(provider).toMatch(/priority: notice\.kind === 'ERROR' \? 'high' : 'low'/)
  })
  it('is read only when the owner closed it', () => {
    expect(toast).toMatch(/onPointerUpCapture=\{closing\}[\s\S]*onClickCapture=\{closing\}[\s\S]*onKeyDownCapture=\{closing\}/)
    expect(provider).toMatch(/onClose: \(\) => \{[\s\S]*if \(byOwner\.current\) setRead\(/)
  })
  it('leaves the sheet behind it alone', () => {
    expect(toast).toMatch(/event\.key === 'Escape'\) event\.nativeEvent\.stopImmediatePropagation\(\)/)
    expect(toast).toMatch(/onMouseDown=\{\(event\) => event\.preventDefault\(\)\}/)
  })
  it('makes way for the panel', () => {
    expect(source('components/shell/NotificationsBell.tsx')).toMatch(/useEffect\(\(\) => \{\s*if \(!open\) return;?\s*return panelOpened\(\)/)
  })
})

it('has one toast library', () => {
  const files = execSync('git ls-files -co --exclude-standard app components lib scripts package.json').toString().trim().split('\n').filter((path) => existsSync(path))
  expect(files.filter((path) => /\.(tsx?|css|mjs|json)$/.test(path) && /sonner/i.test(source(path)))).toEqual([])
})
