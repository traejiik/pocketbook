import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropLedgerMove, goToLedgerMonth, setLedgerParam, settleLedgerMove, withLedgerParam } from '@/lib/transactions/query'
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

describe('a filter chosen while another month is loading', () => {
  const replaceState = vi.fn()
  const push = vi.fn()
  const at = (href: string) => vi.stubGlobal('window', { location: { href: `http://localhost${href}` }, history: { replaceState } })
  beforeEach(() => at('/transactions?month=2026-12'))
  afterEach(() => { dropLedgerMove(); vi.unstubAllGlobals(); replaceState.mockReset(); push.mockReset() })

  it('goes on to that month with the filter, instead of cancelling the move', () => {
    goToLedgerMonth('2026-11', push)
    setLedgerParam('type', 'EXPENSE')
    setLedgerParam('q', 'spar')
    expect(replaceState).not.toHaveBeenCalled()
    expect(push.mock.calls.map(([href]) => href)).toEqual([
      '/transactions?month=2026-11',
      '/transactions?month=2026-11&type=EXPENSE',
      '/transactions?month=2026-11&type=EXPENSE&q=spar',
    ])
  })

  it('goes back to changing the address in place once the month is there', () => {
    goToLedgerMonth('2026-11', push)
    settleLedgerMove()
    setLedgerParam('q', 's')
    expect(push).toHaveBeenLastCalledWith('/transactions?month=2026-11&q=s')
    at('/transactions?month=2026-11&q=s')
    settleLedgerMove()
    setLedgerParam('q', 'sp')
    expect(replaceState).toHaveBeenCalledWith(null, '', '/transactions?month=2026-11&q=sp')
  })

  it('forgets the move when the reader goes Back or leaves the page', () => {
    goToLedgerMonth('2026-11', push)
    dropLedgerMove()
    setLedgerParam('q', 's')
    expect(replaceState).toHaveBeenCalledWith(null, '', '/transactions?month=2026-12&q=s')
  })
})

describe('the search lives in the address', () => {
  it('shows what is applied after Back and after arriving from another page', () => {
    // An input being typed in is left alone, except when the browser's history moved.
    expect(source('components/transactions/SearchField.tsx')).toContain("addEventListener('popstate'")
    expect(source('components/shell/Header.tsx')).toMatch(/<SearchField\s+key=\{/)
  })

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
