import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/export', () => ({ exportTransactionsCsv: vi.fn() }))
const { ExportForm, initialRange } = await import('@/components/transactions/ExportTransactions')

const source = (path: string) => readFileSync(path, 'utf8')
const file = source('components/transactions/ExportTransactions.tsx')

describe('the export form', () => {
  const html = renderToStaticMarkup(createElement(ExportForm, { month: '2026-12', onDone() {} }))
  const text = html.replace(/<[^>]+>/g, '')

  it('starts at the month on the page, ready to download', () => {
    expect(text).toContain('Every transaction in December 2026.')
    expect(html).toMatch(/aria-pressed="true"[^>]*>This month</)
    expect(text).toContain('Download CSV')
  })

  it('has one button and no explanation', () => {
    expect(text).not.toContain('Cancel')
    expect(text).not.toContain('re-imports')
  })

  it('offers the whole month as the range, but no day after today', () => {
    expect(initialRange('2026-02', '2026-07-15')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(initialRange('2026-07', '2026-07-15')).toEqual({ from: '2026-07-01', to: '2026-07-15' })
  })

  it('says so when the request itself fails', () => {
    expect(file).toMatch(/await settle\(exportTransactionsCsv\([\s\S]*if \('error' in result\) \{\s*setProblem\(result\.error\)/)
  })
})

describe('where export opens', () => {
  it('opens under its button from tablets up, and as a sheet on phones', () => {
    expect(source('components/transactions/LedgerToolbar.tsx')).toMatch(/<ExportPopover month=\{month\} className="[^"]*max-md:hidden/)
    expect(source('components/transactions/TransactionsView.tsx')).toMatch(/<ExportSheet month=\{monthKey\} className="[^"]*md:hidden/)
    // The panel leaves with its button when the window becomes a phone's width.
    expect(file).toMatch(/<PopoverContent[^>]*className="[^"]*max-md:hidden/)
  })

  it('is no longer a dialog, and takes the month from the page and not the address', () => {
    expect(file).not.toContain('ui/dialog')
    expect(file).not.toContain('window.location')
  })
})
