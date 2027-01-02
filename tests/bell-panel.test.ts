import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { POPOVER_PANEL } from '@/components/ui/popover'

vi.mock('@/server-actions/bell', () => ({}))

import { BellPanel } from '@/components/bell/BellPanel'
import { NotificationsProvider } from '@/components/providers/notifications-context'
import type { BellData, Notice } from '@/lib/bell/types'

const source = (path: string) => readFileSync(path, 'utf8')
const notice = (id: string, more: Partial<Notice> = {}): Notice => ({
  id, kind: 'DONE', title: `Title ${id}`, detail: null, place: 'Recurring', amount: null, category: null, read: false, at: '2026-12-02T12:00:00.000Z', ...more,
})
const panel = (data: Partial<BellData>, { dueCount = 0, startOpen = false } = {}) => renderToStaticMarkup(createElement(
  NotificationsProvider,
  { bell: { fresh: [], read: [], readCount: 0, ...data }, dueCount } as Parameters<typeof NotificationsProvider>[0],
  createElement(BellPanel, { startOpen }),
))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the panel', () => {
  const read = [notice('r', { read: true, amount: { value: 990, currency: 'HUF', type: 'EXPENSE' } })]

  it('shows new ones, with the page a message came from when it has no line of its own', () => {
    const html = text(panel({ fresh: [notice('a'), notice('b', { detail: 'Try again.' })] }))
    expect(html).toContain('Title a Recurring')
    expect(html).toContain('Title b Try again.')
    expect(html).not.toContain('Read ·')
  })
  it('keeps read ones closed under their number, and not the number loaded', () => {
    const html = panel({ read, readCount: 212 })
    expect(text(html)).toContain('Nothing new')
    expect(text(html)).toContain('Read · 212')
    expect(html).not.toContain('Title r')
    expect(html).not.toContain('Delete all')
  })
  it('opened, offers to delete them all, and the older ones only when there are some', () => {
    const html = panel({ read, readCount: 212 }, { startOpen: true })
    expect(html).toContain('Title r')
    expect(html).not.toContain('text-expense')
    expect(html).toContain('Delete all')
    expect(html).toContain('Show older')
    expect(panel({ read, readCount: 1 }, { startOpen: true })).not.toContain('Show older')
  })
  it('has both actions on every row as named buttons', () => {
    const html = panel({ fresh: [notice('a')], read, readCount: 1 }, { startOpen: true })
    expect(html).toContain('aria-label="Mark as read: Title a"')
    expect(html).toContain('aria-label="Delete: Title a"')
    expect(html).toContain('aria-label="Mark as new: Title r"')
    expect(html.match(/data-base-ui-swipe-ignore/g)).toHaveLength(2)
  })
  it('ends the new ones with what is due, which cannot be marked or deleted', () => {
    const html = panel({ fresh: [notice('a')] }, { dueCount: 8 })
    expect(text(html)).toMatch(/Title a[\s\S]*8 recurring payments Due in the next 3 days Today/)
    expect(html.match(/data-row/g)).toHaveLength(1)
    expect(text(panel({}, { dueCount: 1 }))).toContain('1 recurring payment ')
  })
  it('says what it is for when there is nothing', () => {
    expect(text(panel({}))).toContain('No notifications What you add or change, and anything that goes wrong, is kept here for 90 days.')
  })
})

it('marks what it showed as read when it has closed, not when it opens', () => {
  const bell = source('components/shell/NotificationsBell.tsx')
  expect(bell.match(/onOpenChange=\{setOpen\} onOpenChangeComplete=\{closed\}/g)).toHaveLength(2)
  expect(bell).toContain('if (!isOpen) markShown()')
  expect(source('components/providers/notifications-context.tsx')).toMatch(/markShown = [\s\S]*?filter\(\(id\) => !keptNew\.current\.has\(id\)\), true\)/)
})

it('asks before it deletes them all, with the number there really are', () => {
  const file = source('components/bell/BellPanel.tsx')
  expect(file).toMatch(/<QuestionPanel\s+title=\{[^\n]*all \$\{readCount\} read notifications/)
  expect(file).toMatch(/inert=\{asking\}/)
  expect(file).toMatch(/event\.key !== 'Escape'\) return\s+event\.stopPropagation\(\)\s+event\.nativeEvent\.stopImmediatePropagation/)
})

it('moves the focus on before the row with it goes', () => {
  const file = source('components/bell/BellPanel.tsx')
  expect(file).toMatch(/data-act="\$\{from\.dataset\.act\}"[^\n]*\.focus\(\)\n\s+change\(\)/)
  expect(file).not.toContain('requestAnimationFrame')
})

it('is 400px with 26px corners, or the shared sheet on phones', () => {
  const bell = source('components/shell/NotificationsBell.tsx')
  expect(bell).toMatch(/POPOVER_PANEL, '[^']*w-\[400px\]/)
  expect(POPOVER_PANEL).toContain('rounded-[26px]')
  // Tall enough to look like a list of messages, also with one or none in it.
  expect(bell).toMatch(/<SheetContent side="bottom" className="min-h-\[64dvh\]/)
  expect(bell).toContain('<SheetHeader title="Notifications" description={kept} />')
})
