import { readdirSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { PlaceholderId } from '@/lib/page-move'

vi.mock('@/server-actions/transactions', () => ({}))

const { PagePlaceholder } = await import('@/components/placeholders')
const { Skeleton } = await import('@/components/ui/skeleton')

const PATHS: Record<PlaceholderId, string> = {
  dashboard: '/dashboard', transactions: '/transactions', recurring: '/recurring', savings: '/savings',
  categories: '/categories', insights: '/insights', settings: '/settings', profile: '/settings/profile',
}
const IDS = Object.keys(PATHS) as PlaceholderId[]
const html = (id: PlaceholderId, { path = PATHS[id], today = '2026-12-29' } = {}) =>
  renderToStaticMarkup(createElement(PagePlaceholder, { id, path, today, anchor: 'HUF', model: 'llama3.1:8b' }))
/** The page's words, each element's own. */
const texts = (markup: string) => markup.replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean)

describe('a page’s placeholder', () => {
  it.each([
    ['dashboard', 15], ['transactions', 20], ['recurring', 7], ['savings', 14], ['categories', 9], ['insights', 3],
  ] as const)('%s has %i rows', (id, rows) => {
    expect(html(id).match(/data-placeholder-row/g)).toHaveLength(rows)
  })

  it.each([
    ['dashboard', ['Balance', 'Income', 'Expenses', 'Net', 'Savings', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Spending Breakdown', 'December', 'See all', 'Upcoming renewals', 'Recent activity', 'Total saved', 'Insights']],
    ['transactions', ['December', 'Net', 'Net Trend', '1 Dec', '31 Dec', 'All', 'Export CSV', 'Description', 'Amount', 'In HUF', 'Spending by category', 'All categories']],
    ['recurring', ['All', 'New rule', 'Net each month', 'Next up', 'Coming up', '7 days', 'Tue', '29', '5', 'Subscriptions', 'a month']],
    ['savings', ['Total saved', 'Jan', 'Dec', 'Add', 'Withdraw', 'History', 'Total savings', 'Total after', 'New pot']],
    ['categories', ['Expenses', 'Income', 'Savings', 'Last 3 months', 'New expense category', 'Most Used', 'Unchanged Every Month']],
    ['insights', ['Regenerate', 'llama3.1:8b', 'Recommended Actions', 'Next']],
    ['settings', ['Wallet', 'Insights', 'Notifications', 'Devices', 'Data', 'Wallet', 'Main currency', 'Exchange rates', 'Add a currency']],
    ['profile', ['Wallet', 'Identity', 'Display Name', 'Sign-in page', 'Password', 'Update password']],
  ] as const)('%s has its real names', (id, names) => {
    expect(texts(html(id))).toEqual(expect.arrayContaining([...names]))
  })

  it('goes over the new year, and knows a short month', () => {
    expect(texts(html('dashboard', { today: '2027-02-03' }))).toEqual(expect.arrayContaining(['Sep', 'Dec', 'Jan', 'Feb', 'February']))
    expect(texts(html('transactions', { today: '2027-02-03' }))).toContain('28 Feb')
    expect(texts(html('transactions', { today: '2028-02-03' }))).toContain('29 Feb')
  })

  it('has the page’s own coloured top, and only where the page has one', () => {
    expect(html('dashboard')).toContain('data-top="green"')
    expect(html('transactions')).toContain('data-top="blue"')
    for (const id of IDS.slice(2)) expect(html(id)).not.toContain('data-top')
  })

  it('shows the list on phones at /settings, and the page everywhere else', () => {
    const phone = (path: string, id: PlaceholderId = 'settings') => html(id, { path }).match(/<div class="[^"]*min-w-0[^"]*"/g)!.slice(0, 1)[0]
    expect(phone('/settings')).not.toContain('max-md:hidden')
    expect(phone('/settings/money')).toContain('max-md:hidden')
    expect(phone('/settings/profile', 'profile')).toContain('max-md:hidden')
    // A section without a shape of its own never shows Money's rows.
    expect(texts(html('settings', { path: '/settings/data' }))).not.toContain('Main currency')
  })

  it.each(IDS)('%s can be neither read nor used, and makes nothing up', (id) => {
    const markup = html(id)
    expect(markup).toMatch(/^<div data-placeholder="\w+" inert="" aria-hidden="true">/)
    expect(markup).not.toMatch(/Loading|style="[^"]*#[0-9a-f]{3,6}/i)
    // Only a currency's name may stand where an amount goes.
    expect(texts(markup).join(' ')).not.toMatch(/\d[\d\s,]*Ft|%/)
    expect(markup).not.toContain('motion-rise')
  })

  it('has the page’s own classes, so nothing moves when it lands', () => {
    const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx')).map((file) => `${dir}/${file}`)
    const literals = (file: string) => [...readFileSync(file, 'utf8').matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)]
      .map((m) => (m[1] ?? m[2]).split(/\s+/).filter(Boolean))
    const real = [...files('components'), ...files('app')]
      .filter((file) => !file.startsWith('components/placeholders/')).flatMap(literals).map((list) => new Set(list))
    const lost = files('components/placeholders').flatMap((file) => literals(file)
      // Long ones only: a short one is a grey bar, or chance.
      .filter((list) => list.length >= 9 && !real.some((set) => list.every((name) => set.has(name))))
      .map((list) => `${file}: ${list.join(' ')}`))
    expect(lost).toEqual([])
  })
})

describe('Skeleton', () => {
  const classes = (props: object) => renderToStaticMarkup(createElement(Skeleton, props))
  it('is grey on the page, and the text’s colour on a coloured top or tile', () => {
    expect(classes({})).toContain('bg-foreground/11')
    expect(classes({ tone: 'ink' })).toContain('bg-current/24')
  })

  it('fades to half and back in 1.6 seconds', () => {
    const css = readFileSync('app/globals.css', 'utf8')
    expect(css).toMatch(/@keyframes placeholder-fade \{\s*50% \{\s*opacity: 0\.5;/)
    expect(css).toMatch(/placeholder-fade 1\.6s ease-in-out infinite/)
    expect(classes({})).toContain('placeholder-fade')
  })
})
