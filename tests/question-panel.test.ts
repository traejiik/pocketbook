import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { QuestionCard, QuestionPanel } from '@/components/ui/question-panel'
import { closeAttempt, type Question } from '@/lib/forms/close-attempt'

const source = (path: string) => readFileSync(path, 'utf8')

describe('closing a sheet', () => {
  it.each<[string, Question | null, boolean, boolean, string]>([
    // reason, open question, unsaved input, a write running, what happens
    ['escape-key', null, false, false, 'close'],
    ['swipe', null, true, false, 'ask'],
    ['escape-key', 'delete', false, false, 'back'],
    ['escape-key', 'discard', true, false, 'back'],
    ['close-watcher', 'delete', true, false, 'back'],
    ['close-press', 'delete', false, false, 'close'],
    ['close-press', 'delete', true, false, 'ask'],
    ['outside-press', 'discard', true, false, 'ask'],
    ['close-press', 'delete', false, true, 'stay'],
    ['escape-key', 'delete', false, true, 'stay'],
  ])('%s with %s open, unsaved %s, busy %s: %s', (reason, asking, dirty, busy, result) => {
    expect(closeAttempt({ reason, asking, dirty, busy })).toBe(result)
  })
})

describe('the question panel', () => {
  const render = (props: object = {}) => renderToStaticMarkup(createElement(QuestionPanel, {
    title: 'Delete Rent?', description: 'This cannot be undone.', onKeep() {}, ...props,
  }))

  it('puts the safe answer first, and both are plain buttons', () => {
    const html = render({ onConfirm() {} })
    const panel = html.match(/<div[^>]*role="alertdialog"[^>]*>/)![0]
    const [, title] = panel.match(/aria-labelledby="([^"]+)"/)!
    const [, text] = panel.match(/aria-describedby="([^"]+)"/)!
    expect(html).toMatch(new RegExp(`id="${title}"[^>]*>Delete Rent\\?`))
    expect(html).toMatch(new RegExp(`id="${text}"[^>]*>This cannot be undone\\.`))
    expect(html.indexOf('Keep it')).toBeLessThan(html.indexOf('>Delete<'))
    // It sits inside a form, so neither may submit it.
    expect(html.match(/type="button"/g)).toHaveLength(2)
  })

  it('offers only the safe answer when there is nothing to confirm', () => {
    expect(render().match(/<button/g)).toHaveLength(1)
  })

  it('turns both answers off while it works, and only the red one without a choice', () => {
    expect(render({ onConfirm() {}, pending: true }).match(/<button[^>]* disabled=""/g)).toHaveLength(2)
    expect(render({ onConfirm() {}, confirmDisabled: true }).match(/<button[^>]* disabled=""/g)).toHaveLength(1)
  })

  it('can shrink and scroll, so a short screen still reaches the answers', () => {
    expect(render()).toMatch(/^<div[^>]*class="[^"]*min-h-0 shrink overflow-y-auto/)
  })
})

describe('a question on a page', () => {
  const render = (tone?: 'plain' | 'danger') => renderToStaticMarkup(createElement(QuestionCard, {
    title: 'Switch to EUR?', description: 'Once.', keepLabel: 'Keep HUF', confirmLabel: 'Switch', tone, returnTo: 'main-EUR', onKeep() {}, onConfirm() {},
  }))

  it('is blue when nothing is lost, and red otherwise', () => {
    expect(render('plain')).toContain('bg-question-plain')
    expect(render('plain')).not.toContain('bg-destructive-solid')
    expect(render()).toContain('bg-question ')
    expect(render()).toContain('bg-destructive-solid')
  })

  it('stops clear of the tab bar when it scrolls into view', () => {
    expect(render()).toMatch(/^<div[^>]*role="alertdialog"[^>]*class="[^"]*max-md:scroll-mb-/)
  })
})

it('page shortcuts stay quiet under a sheet', () => {
  expect(source('lib/hooks/use-global-keys.ts')).toContain('[role="dialog"], [role="alertdialog"]')
})

describe('deleting a transaction or a rule', () => {
  const forms = ['components/transactions/TransactionForm.tsx', 'components/recurring/RecurringForm.tsx']

  it.each(forms)('%s asks in its own sheet', (path) => {
    expect(source(path)).not.toContain('@/components/ui/dialog')
    expect(source(path)).toContain('<SheetQuestion guard={guard} question={')
    expect(source(path)).toMatch(/onClick=\{guard\.ask\}/)
    expect(source(path)).toContain('data-question-trigger')
  })

  it('a running delete keeps the sheet open and both answers off', () => {
    for (const path of forms) expect(source(path)).toMatch(/useDiscardGuard\(\{[^}]*busy/)
  })

  it('needs no state above the sheet', () => {
    for (const path of ['components/shell/AppShell.tsx', 'components/transactions/TransactionsView.tsx', forms[0]]) {
      expect(source(path)).not.toMatch(/deleteConfirmOpen/i)
    }
  })
})
