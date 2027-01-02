import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/settings/money' }))
vi.mock('@/server-actions/settings', () => {
  const save = vi.fn()
  return { setSubscriptionsCategory: save, setFxAutoSync: save, forceFxSync: save, followDailyRate: save, removeTrackedCurrency: save, setManualRate: save }
})

import { MoneySettings } from '@/app/(app)/settings/money/MoneySettings'
import { SubscriptionsPicker } from '@/app/(app)/settings/money/SubscriptionsPicker'
import { stopTrackingText } from '@/app/(app)/settings/money/CurrencyRate'
import { parseSignedAmount, signedAmountText } from '@/lib/transactions/amount-input'
import { fmtRate } from '@/lib/format'
import { parseRate } from '@/lib/settings/rate-input'

const at = '2027-01-01T03:00:00.000Z'
const base = {
  anchor: 'HUF',
  fxAutoSync: true,
  subscriptions: null as string | null,
  opening: null as { amount: number; currency: string; month: string } | null,
  lastSync: at as string | null,
  nextSync: at,
  currencies: [
    { code: 'CHF', rate: null, mode: 'AUTO' as const, updatedAt: null, direct: false },
    { code: 'EUR', rate: 396.1, mode: 'AUTO' as const, updatedAt: at, direct: true },
    { code: 'GBP', rate: 452, mode: 'MANUAL' as const, updatedAt: at, direct: true },
  ],
}
/** Figures hold no-break spaces. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ')
const render = (over: Partial<typeof base> = {}) => plain(renderToStaticMarkup(h(MoneySettings, { ...base, ...over })))
const row = (html: string, code: string) => html.match(new RegExp(`<a[^>]*href="/settings/money/rates/${code}".*?</a>`))![0]

describe('Money', () => {
  it('leads to every page inside it', () => {
    for (const to of ['main-currency', 'starting-balance', 'subscriptions', 'add-currency', 'rates/EUR']) expect(render()).toContain(`href="/settings/money/${to}"`)
  })

  it('says how each rate is set, and what it is', () => {
    expect(row(render(), 'GBP')).toContain('Set manually')
    expect(row(render(), 'EUR')).toMatch(/Updated <time/)
    expect(row(render(), 'EUR')).toContain('396.10 Ft')
    expect(row(render(), 'CHF')).toContain('No rate yet')
    expect(row(render({ fxAutoSync: false }), 'EUR')).toContain('Updates are off')
    expect(row(render({ fxAutoSync: false }), 'GBP')).toContain('Set manually')
  })

  it('shows the starting balance, a negative one with a real minus', () => {
    expect(render()).toContain('Totals start from zero')
    const set = render({ opening: { amount: -50_000, currency: 'HUF', month: '2026-07' } })
    expect(set).toContain('From 1 July 2026')
    expect(set).toMatch(/−50\s000\sFt/)
  })

  it('names the category that holds subscriptions', () => {
    const link = (html: string) => html.match(/<a[^>]*href="\/settings\/money\/subscriptions".*?<\/a>/)![0]
    expect(link(render())).toContain('Not set')
    expect(link(render({ subscriptions: 'Digital' }))).toContain('Digital')
  })

  it('offers each expense category, with the current one chosen', () => {
    const pick = (categories: { id: string; name: string }[], inUse: string | null) =>
      renderToStaticMarkup(h(SubscriptionsPicker, { categories, inUse }))
    const html = pick([{ id: 'a', name: 'Rent' }, { id: 'b', name: 'Digital' }], 'b')
    expect(html.match(/type="radio"/g)).toHaveLength(2)
    expect(html).toMatch(/<input(?=[^>]*value="b")(?=[^>]*checked)[^>]*>/)
    expect(html).toContain('Recurring groups this category’s rules together.')
    expect(pick([], null)).toContain('Add an expense category first.')
  })

  it('ends with one line that says when it synced, and a link to do it now', () => {
    expect(render()).toMatch(/Last synced <time.*?<\/time>.*?<button[^>]*>Sync now<\/button>/)
    expect(render({ lastSync: null })).toContain('Not synced yet')
  })

  it('does not pulse or claim to be live', () => {
    expect(render()).not.toMatch(/animate-pulse|>\s*Live\s*</)
  })
})

describe('the question about a currency', () => {
  it.each([
    ['EUR', 'HUF', 'Recurring rules and new payments in EUR drop out of your totals until you add it again. Past transactions keep their value.'],
    ['CHF', 'HUF', 'Past transactions keep their value.'],
    ['EUR', 'EUR', 'Recurring rules and new payments in EUR drop out of your totals until you add it again. Past transactions keep their value. Your starting balance is in EUR, so your balance can’t be worked out until then.'],
  ])('%s with a starting balance in %s', (code, opening, text) => {
    expect(stopTrackingText(code, opening)).toBe(text)
  })
})

describe('amounts and rates as typed', () => {
  it.each([['-50 000', -50_000], ['−50 000', -50_000], ['250 000', 250_000], ['12,5', 12.5], ['0', 0], ['', null], ['−', null]])('%s', (text, value) => {
    expect(parseSignedAmount(text)).toBe(value)
  })
  it('reads back what it wrote', () => {
    expect(parseSignedAmount(signedAmountText(-1_250_000.5))).toBe(-1_250_000.5)
    expect(signedAmountText(-50_000)).toMatch(/^−50\s000$/)
  })
  it.each([['391,20', 391.2], ['0.002', 0.002], ['1 250.5', 1250.5], ['', null], ['0', null], ['abc', null], ['1,2,3', null], ['-3', null]])('a rate of %s', (text, value) => {
    expect(parseRate(text)).toBe(value)
  })
  it('a small rate keeps its digits', () => {
    expect(fmtRate(0.002791, 'USD')).toBe('$0.002791')
    expect(fmtRate(1.0834, 'EUR')).toBe('€1.0834')
    expect(plain(fmtRate(396.1, 'HUF'))).toBe('396.10 Ft')
  })
})
