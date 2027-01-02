import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sayNotSaved, saySaved } from '@/lib/transactions/messages'
import { notify, registerBell } from '@/lib/ui-notify'

const source = (path: string) => readFileSync(path, 'utf8')
const settings = (name: string) => source(`app/(app)/settings/${name}.tsx`)

const sent: Record<string, unknown>[] = []
beforeEach(() => {
  vi.stubGlobal('window', { location: { pathname: '/transactions' } })
  registerBell({ push: (notice) => { sent.push(notice as never) }, clear: () => {} })
})
afterEach(() => {
  sent.length = 0
  registerBell(null)
  vi.unstubAllGlobals()
})

const input = { date: '2027-01-02', description: 'Spar weekly shop', note: 'secret note', amount: 15600, currency: 'HUF' as const, type: 'EXPENSE' as const, categoryId: 'gro' }
const groceries = { name: 'Groceries', color: '#FF8A65' }
const holiday = { name: 'Holiday', color: '#4DB6AC' }

describe('a transaction', () => {
  it('added: what it was, where it went and how much, and never the note', () => {
    saySaved(input, groceries)
    expect(sent[0]).toMatchObject({
      kind: 'ADDED', title: 'Spar weekly shop', detail: 'Added to Groceries',
      amount: { value: 15600, currency: 'HUF', type: 'EXPENSE' }, category: { id: null, ...groceries },
    })
    expect(JSON.stringify(sent)).not.toContain('secret')
  })
  it('a pot says which way the money went', () => {
    saySaved({ ...input, type: 'SAVINGS' }, holiday)
    saySaved({ ...input, type: 'WITHDRAWAL' }, holiday)
    expect(sent.map((n) => n.detail)).toEqual(['Moved into Holiday', 'Taken out of Holiday'])
  })
  it('the amount has no sign of its own', () => {
    saySaved({ ...input, amount: -15600 }, groceries)
    expect(sent[0].amount).toMatchObject({ value: 15600 })
  })
  it('changed, with what the server adds', () => {
    saySaved({ ...input, id: 't1' }, groceries, 'The rule has moved on since.')
    saySaved({ ...input, id: 't1' }, groceries)
    expect(sent.map((n) => [n.kind, n.title, n.detail])).toEqual([
      ['DONE', 'Spar weekly shop saved', 'The rule has moved on since.'],
      ['DONE', 'Spar weekly shop saved', null],
    ])
  })
  it('not saved: which one, and why', () => {
    sayNotSaved({ ...input, id: 't1', description: 'Taxi home' }, 'Could not reach Pocketbook. Try again.')
    sayNotSaved({ ...input, description: 'Taxi home' }, 'The pot is too small.')
    expect(sent.map((n) => [n.kind, n.title, n.detail])).toEqual([
      ['ERROR', 'Not saved', 'Your edit to Taxi home was undone. Could not reach Pocketbook. Try again.'],
      ['ERROR', 'Not saved', 'Taxi home was not added. The pot is too small.'],
    ])
  })
  it('both places that save one say the same', () => {
    for (const path of ['components/shell/AppShell.tsx', 'components/transactions/TransactionsView.tsx']) {
      expect(source(path)).toContain('return sayNotSaved(input, result.error)')
      expect(source(path)).toContain('saySaved(input, category, result.notice)')
    }
  })
})

it('a question names the merchant with a capital', () => {
  notify.ask('spar', { id: 'gro', ...groceries })
  expect(sent[0]).toMatchObject({ kind: 'QUESTION', title: 'Spar', detail: 'From now on', category: { id: 'gro' } })
})

const SAID: [string, string[]][] = [
  ['components/transactions/TransactionForm.tsx', ['`${editingTx.description} deleted`', '`${editingTx.description} not deleted`']],
  ['components/transactions/TransactionsView.tsx', ["`${plural(result.count, 'transaction')} reviewed`", "'Not marked as reviewed'"]],
  ['components/transactions/ExportTransactions.tsx', ["`Exported ${plural(result.count, 'transaction')}`"]],
  ['components/recurring/RecurringForm.tsx', ["`${values.name} ${saved ? 'saved' : 'created'}`", "`${plural(result.backfilledCount, 'past payment')} added, ${range}`"]],
  ['app/(app)/recurring/RecurringView.tsx', ['`${rule.name} archived`', '`${rule.name} deleted`', '`${rule.name} restored`', '`${rule.name} not archived`', '`${rule.name} not deleted`', '`${rule.name} not restored`', "'Category not saved'"]],
  ['components/shell/AppShell.tsx', ["`${plural(result.transactionsCreated, 'recurring payment')} logged`"]],
  ['components/import/RecurringImportReview.tsx', ["`${plural(result.backfilled, 'past charge')} logged`"]],
  ['components/insights/InsightsView.tsx', ["'Feedback not saved'"]],
  ['components/categories/CategoryForm.tsx', ["`${current?.name ?? 'Category'} not deleted`"]],
  ['app/(app)/settings/ProfileSettings.tsx', ["'Names saved'"]],
  ['app/(app)/settings/money/MainCurrency.tsx', ['`Main currency is now ${code}`', "'Main currency not changed'"]],
  ['app/(app)/settings/money/AddCurrency.tsx', ['`${wanted} added`']],
  ['app/(app)/settings/money/CurrencyRate.tsx', ['`${code} removed`', '`${code} not removed`', '`Rate for ${code} saved`', '`Rate for ${code} not saved`', '`${code} follows the daily rate`', '`${code} has today’s rate`']],
  ['app/(app)/settings/money/MoneySettings.tsx', ["'Rates updated'", "'Rates not updated'"]],
  ['app/(app)/settings/money/StartingBalance.tsx', ["'Starting balance saved'", "'Starting balance not saved'"]],
  ['app/(app)/settings/money/SubscriptionsPicker.tsx', ['`Subscriptions come from ${', "'Category not saved'"]],
  ['app/(app)/settings/ModelPicker.tsx', ['`Insights now use ${name}`', "'Model not changed'"]],
  ['app/(app)/settings/WebhookSettings.tsx', ["'Webhook saved'", "'Webhook not saved'", "'Discord disconnected'", "'Discord not disconnected'", "'Test sent'", "'Test not sent'"]],
  ['app/(app)/settings/BackupSettings.tsx', ["'Backed up', { detail: 'Checked and safe to restore' }", "'Not backed up'"]],
  ['app/(app)/settings/DataSettings.tsx', ["`Exported ${plural(count, 'recurring rule')}`", "'All data cleared'", "'Data not cleared'"]],
  ['app/(app)/settings/DeviceDetails.tsx', ['`${name} disconnected`', '`${name} not disconnected`']],
]

it.each(SAID)('%s says what happened', (path, messages) => {
  for (const message of messages) expect(source(path)).toContain(message)
})

const CALLERS = [...SAID.map(([path]) => path), 'app/(app)/settings/AutoFileRulesSettings.tsx', 'components/settings/rows.tsx', 'components/settings/use-saved.ts']

it.each(CALLERS)('%s has no full stop in a title, and a reason under every error', (path) => {
  const file = source(path)
  expect(file).not.toMatch(/notify\.(success|error)\((['`])[^'`\n]*\.\2/)
  expect(file).not.toMatch(/notify\.error\([^,\n]*\)/)
  expect(file).not.toContain('Transaction updated')
})

it('a switch that could not be saved names what it was', () => {
  expect(settings('NotificationSettings').match(/'Notifications not changed'/g)).toHaveLength(2)
  expect(settings('ProfileSettings')).toContain("'Email setting not changed'")
  expect(settings('InsightsSettings')).toContain("'Check-ins not changed'")
  expect(settings('money/MoneySettings')).toContain("'Daily rates not changed'")
})
