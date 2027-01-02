import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }) }))
vi.mock('@/server-actions/backups', () => ({ runBackupNow: vi.fn() }))
vi.mock('@/server-actions/export', () => ({ exportRecurringCsv: vi.fn() }))
vi.mock('@/server-actions/settings', () => ({ clearAllData: vi.fn() }))
vi.mock('@/server-actions/category-rules', () => ({ deleteCategoryRule: vi.fn(), createCategoryRule: vi.fn() }))
vi.mock('@/server-actions/import', () => ({ previewTransactionImport: vi.fn(), previewRecurringImport: vi.fn() }))
vi.mock('@/components/import/TransactionImportReview', () => ({ TransactionImportReview: () => null }))
vi.mock('@/components/import/RecurringImportReview', () => ({ RecurringImportReview: () => null }))

import { AutoFileRulesSettings } from '@/app/(app)/settings/AutoFileRulesSettings'
import { DataSettings } from '@/app/(app)/settings/DataSettings'
import { readBackupStatus, type BackupStatus } from '@/lib/operations/backup'

const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replaceAll('\u00a0', ' ').replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
const render = (backupStatus: BackupStatus | null) =>
  renderToStaticMarkup(h(DataSettings, { backupStatus, nextBackupRun: '2027-01-02T02:30:00.000Z', dbSize: '38 MB', ruleCount: 8 }))

const good: BackupStatus = {
  version: 1, status: 'success', attemptedAt: '2027-01-01T02:30:00.000Z', successfulAt: '2027-01-01T02:30:05.000Z',
  filename: 'pocketbook-20270101-023000.dump', sizeBytes: 4_400_000, kept: 14,
}

describe('backups', () => {
  it('a healthy one shows its file, its size and how many are kept', () => {
    const text = words(render(good))
    for (const part of ['Healthy', 'pocketbook-20270101-023000.dump', '4.2 MB', '14 backups']) expect(text).toContain(part)
    expect(text).not.toContain('Last attempt')
  })

  it('a failed one says why, when it was tried and when the last good one was', () => {
    const text = words(render({ ...good, status: 'failed', attemptedAt: '2027-01-02T02:30:00.000Z', error: 'pg_dump: disk full' }))
    for (const part of ['The last try failed.', 'Last good one', 'pg_dump: disk full', 'Last attempt']) expect(text).toContain(part)
  })

  it('says when one is running, and leaves the button on: the page may be old, and the server refuses a second one', () => {
    const html = render({ ...good, status: 'running' })
    expect(words(html)).toContain('Backing up now')
    expect(html.match(/<button[^>]*id="back-up"[^>]*>/)![0]).not.toContain('disabled=""')
  })

  it('says so when there is none', () => expect(words(render(null))).toContain('None yet'))
})

it('keeps both column hints', () => {
  const text = words(render(good))
  expect(text).toContain('Columns: date, description, amount, currency, type, category (name) or category_id , optional recurring_rule_name and note . You review every row before anything is saved; an export from the Transactions page re-imports as duplicates.')
  expect(text).toContain('Required columns are name, amount, currency, cycle, next_due, kind . Use the recurring CSV export as a template for interval, billing day, category, and installment fields. The review shows any past charges each rule will log.')
})

it('clears nothing without asking, and keeps the question when it fails', () => {
  expect(render(good)).not.toContain('alertdialog')
  const source = readFileSync('app/(app)/settings/DataSettings.tsx', 'utf8')
  const clear = source.slice(source.indexOf('const clear ='), source.indexOf('return ('))
  expect(clear.slice(clear.indexOf('catch'))).not.toContain('setAsking')
  expect(source).toContain('and your auto-file rules. Your profile and settings stay. This cannot be undone.')
  expect(readFileSync('server-actions/settings.ts', 'utf8')).toMatch(/prisma\.\$transaction\(\[\s+prisma\.aiInsight\.deleteMany/)
})

it('one cut short by a restart counts as failed, not as still running', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'backup-'))
  const running = { ...good, status: 'running', source: 'manual', attemptedAt: '2027-01-02T10:00:00.000Z' }
  await writeFile(path.join(dir, 'last-backup.json'), JSON.stringify(running))
  expect(await readBackupStatus(dir, new Date('2027-01-02T10:20:00Z'))).toMatchObject({ status: 'running' })
  expect(await readBackupStatus(dir, new Date('2027-01-02T10:40:00Z'))).toMatchObject({
    status: 'failed', error: 'It stopped before it finished.', successfulAt: good.successfulAt,
  })
  await rm(dir, { recursive: true })
})

describe('auto-file rules', () => {
  const rule = { id: 'r1', pattern: 'lidl', match: 'CONTAINS' as const, hitCount: 42, lastMatchedAt: null, category: { name: 'Groceries', color: '#8fb573' } }

  it('names every remove button after its rule', () => {
    const html = renderToStaticMarkup(h(AutoFileRulesSettings, { rules: [rule] }))
    expect(html).toContain('aria-label="Remove rule lidl"')
    expect(words(html)).toContain('contains, 42 filed')
    expect(words(html)).toContain('1 rule ')
  })

  it('says how to add one when there are none', () => {
    const html = renderToStaticMarkup(h(AutoFileRulesSettings, { rules: [] }))
    expect(html).toContain('Add rules from a category, or keep Remember on while reviewing an import.')
    expect(html).not.toContain('<input')
  })
})

it('has no dialogs left', () => {
  expect(existsSync('components/ui/dialog.tsx')).toBe(false)
  for (const dir of ['app', 'components']) {
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))) {
      expect(readFileSync(`${dir}/${file}`, 'utf8'), file).not.toContain('ui/dialog')
    }
  }
})
