import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/settings', () => ({ addTrackedCurrency: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), usePathname: () => '/settings/money/add-currency' }))

import { AddCurrency } from '@/app/(app)/settings/money/AddCurrency'
import { currenciesToOffer } from '@/lib/settings/currencies'

const codes = (inUse: string[]) => currenciesToOffer(inUse).map((c) => c.code)

describe('the currencies offered', () => {
  it('leave out what is in use already', () => {
    expect(codes(['HUF', 'EUR', 'GBP', 'USD'])).toEqual(['CHF', 'PLN', 'CZK', 'RON', 'SEK', 'TRY'])
  })
  it('start with the ones an amount can be entered in', () => {
    expect(codes(['EUR', 'CHF'])).toEqual(['HUF', 'USD', 'GBP', 'PLN', 'CZK', 'RON'])
  })
  it('run out in the end', () => {
    expect(codes(['EUR', 'USD', 'GBP', 'HUF', 'CHF', 'PLN', 'CZK', 'RON', 'SEK', 'TRY', 'CAD', 'JPY'])).toEqual([])
  })
})

describe('the page', () => {
  const html = (inUse: string[]) => renderToStaticMarkup(createElement(AddCurrency, { fxAutoSync: true, common: currenciesToOffer(inUse) }))
  it('has a button for each, named after its currency', () => {
    expect(html(['HUF'])).toMatch(/<button[^>]*aria-labelledby="add-EUR-label add-EUR"/)
    expect(html(['HUF'])).toContain('Common currencies')
  })
  it('has no empty list', () => {
    const all = renderToStaticMarkup(createElement(AddCurrency, { fxAutoSync: true, common: [] }))
    expect(all).not.toContain('Common currencies')
    expect(all).toContain('Currency code')
  })
})
