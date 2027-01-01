import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { withLedgerParam } from '@/lib/transactions/query'
import { SearchField } from '@/components/transactions/SearchField'

const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8')

describe('withLedgerParam', () => {
  const href = '/transactions?month=2026-12&type=EXPENSE'

  it('sets one filter and keeps the rest', () => {
    expect(withLedgerParam(href, 'q', 'spar')).toBe('/transactions?month=2026-12&type=EXPENSE&q=spar')
    expect(withLedgerParam(`${href}&q=spar`, 'type', 'INCOME')).toBe('/transactions?month=2026-12&type=INCOME&q=spar')
  })

  it('removes a filter that is empty', () => {
    expect(withLedgerParam(`${href}&q=spar`, 'q', '')).toBe(href)
    expect(withLedgerParam('/transactions?q=spar', 'q', null)).toBe('/transactions')
  })

  it('reads a full address too, and brings any text back whole', () => {
    const next = withLedgerParam('http://localhost:3000/transactions?month=2026-12#top', 'q', '“é & +” ')
    expect(next.startsWith('/transactions?month=2026-12&q=')).toBe(true)
    expect(new URL(next, 'http://x').searchParams.get('q')).toBe('“é & +” ')
  })
})

describe('the search lives in the address', () => {
  it('is read from there, with no second copy', () => {
    const view = source('components/transactions/TransactionsView.tsx')
    expect(view).not.toMatch(/const \[(search|typeFilter)\s*,/)
    expect(view).toContain("setLedgerParam('type'")
    expect(source('components/shell/Header.tsx')).toContain('<SearchField')
  })

  it('leaves the letters to the browser, so none is lost while the address catches up', () => {
    const field = source('components/transactions/SearchField.tsx')
    expect(field).toContain('defaultValue={value}')
    expect(field).not.toMatch(/\svalue=\{value\}/)
    expect(field).toContain('document.activeElement')
  })

  it('offers to clear only what is there', () => {
    const render = (value: string) => renderToStaticMarkup(createElement(SearchField, {
      value, onValue: () => {}, label: 'Search December', placeholder: 'Search…',
    }))
    expect(render('spar')).toContain('aria-label="Clear search"')
    expect(render('spar')).toContain('value="spar"')
    expect(render('')).not.toContain('Clear search')
    expect(render('')).toContain('aria-label="Search December"')
  })
})
