import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/server-actions/bell', () => ({ saveNotice: vi.fn(), markNotices: vi.fn() }))

import { NotificationsProvider } from '@/components/providers/notifications-context'
import { NotificationsBell } from '@/components/shell/NotificationsBell'
import type { BellData, NewNotice, Notice } from '@/lib/bell/types'
import { clearBell, notify, registerBell } from '@/lib/ui-notify'

const source = (path: string) => readFileSync(path, 'utf8')
const notice: Notice = { id: 'a', kind: 'DONE', title: 'Gym archived', detail: null, place: 'Recurring', amount: null, category: null, read: false, at: '2027-01-02T12:00:00.000Z' }
const bell = (data: Partial<BellData>, dueCount = 0) => renderToStaticMarkup(
  createElement(NotificationsProvider, { bell: { fresh: [], read: [], readCount: 0, ...data }, dueCount } as Parameters<typeof NotificationsProvider>[0], createElement(NotificationsBell)),
)

describe('the dot on the bell', () => {
  const dot = 'bg-expense'
  it('is in the first page when something is new or due', () => {
    expect(bell({ fresh: [notice] })).toContain(dot)
    expect(bell({}, 3)).toContain(dot)
  })
  it('is not there when all is read', () => {
    expect(bell({ read: [{ ...notice, read: true }], readCount: 1 })).not.toContain(dot)
  })
  it('starts from what the layout loaded', () => {
    expect(source('app/(app)/layout.tsx')).toMatch(/getBell\(\),[\s\S]*<NotificationsProvider bell=\{bell\}/)
  })
})

describe('notify', () => {
  const kept: NewNotice[] = []
  beforeEach(() => {
    kept.length = 0
    vi.stubGlobal('window', { location: { pathname: '/settings/money' } })
    registerBell({ push: (one) => kept.push(one), clear: () => { kept.length = 0 } })
  })
  afterEach(() => {
    registerBell(null)
    vi.unstubAllGlobals()
  })

  it('keeps errors too, with the page they came from', () => {
    notify.error('Could not switch. Nothing has changed.')
    notify.success('Logged 2 recurring transactions.', { place: 'Recurring', detail: 'Today' })
    expect(toast.error).toHaveBeenCalledOnce()
    expect(kept).toEqual([
      expect.objectContaining({ kind: 'ERROR', title: 'Could not switch. Nothing has changed.', detail: null, place: 'Settings' }),
      expect.objectContaining({ kind: 'DONE', detail: 'Today', place: 'Recurring' }),
    ])
    expect(kept[0].id).not.toBe(kept[1].id)
    clearBell()
    expect(kept).toEqual([])
  })
})

it('says nothing about a message that could not be saved', () => {
  const provider = source('components/providers/notifications-context.tsx')
  expect(provider).not.toMatch(/console\.|notify\.|toast/)
  // Each write has its own catch, or the browser logs the failure.
  expect(provider.match(/\.catch\(\(\) => \{\}\)/g)?.length).toBe(provider.match(/(saveNotice|markNotices)\(/g)?.length)
})

it('sends every message through notify', () => {
  const files = execSync("git ls-files -co --exclude-standard app components lib").toString().trim().split('\n').filter((path) => /\.tsx?$/.test(path))
  expect(files.filter((path) => /from ['"]sonner['"]/.test(source(path)))).toEqual([
    'components/transactions/ExportTransactions.tsx', // no transactions in the range
    'components/transactions/TransactionForm.tsx', // mistakes in the form
    'components/transactions/TransactionsView.tsx', // the File question
    'components/ui/sonner.tsx',
    'lib/ui-notify.ts',
  ])
})

it('does not keep the raw output of a backup that failed', () => {
  expect(source('app/(app)/settings/BackupSettings.tsx')).not.toMatch(/notify\.error\([^)]*result\.error/)
})
