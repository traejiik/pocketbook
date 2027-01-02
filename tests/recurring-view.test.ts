import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { boardRules, rule, TODAY } from './fixtures/recurring-board'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/recurring' }))
vi.mock('@/server-actions/settings', () => ({ setSubscriptionsCategory: vi.fn() }))
vi.mock('@/server-actions/recurring', () => ({
  upsertRecurringRule: vi.fn(), archiveRecurringRule: vi.fn(), unarchiveRecurringRule: vi.fn(), deleteRecurringRule: vi.fn(),
}))

import { RecurringView } from '@/app/(app)/recurring/RecurringView'
import { ArchivedRules } from '@/components/recurring/ArchivedRules'
import { GroupTotal } from '@/components/recurring/GroupTile'
import { FabProvider } from '@/components/providers/fab-context'
import type { RuleGroup } from '@/lib/recurring/overview'
import type { SerialisedRule } from '@/lib/recurring/view-model'

/** Figures hold no-break spaces. */
const plain = (html: string) => html.replaceAll('\u00a0', ' ').replaceAll('&#x27;', "'")
const words = (html: string) => plain(html).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

function render(rules: SerialisedRule[], over: Partial<Parameters<typeof RecurringView>[0]> = {}) {
  const props = { rules, archivedRules: [], categories: [], anchorCurrency: 'HUF', rates: {}, today: TODAY, subscriptionsId: 'Subscriptions', ...over }
  return plain(renderToStaticMarkup(h(FabProvider, null, h(RecurringView, props))))
}
const without = (...names: string[]) => boardRules.filter((r) => !names.includes(r.name))
const subscription = (name: string, nextDue = '2027-01-22') => rule({ name, category: 'Subscriptions', amount: 2_000, nextDue })
const plan = (name: string, over: Partial<SerialisedRule> = {}) =>
  rule({ amount: 10_000, nextDue: '2027-01-16', installmentPaid: 1, installmentTotal: 3, ...over, name, category: 'Shopping' })

describe('the headline', () => {
  it('says what is left each month, its share, and where the rest goes', () => {
    const html = render(boardRules)
    expect(html).toContain('Net each month')
    expect(words(html)).toMatch(/Net each month\|[\d ]+\| Ft\|\d+% of 800 000 Ft\|/)
    expect(words(html)).toMatch(/\|Net\|[\d ]+ Ft\|Expenses\|[\d ]+ Ft\|Savings\|150 000 Ft\|/)
  })

  it('reads correctly with more going out than coming in, and with no income', () => {
    const over = render([...boardRules, rule({ name: 'Car', category: 'Transport', amount: 900_000 })])
    expect(words(over)).toMatch(/Net each month\|−[\d ]+\| Ft\|More than your 800 000 Ft income\|/)
    const none = render(without('Salary'))
    expect(none).toContain('No recurring income yet')
    expect(none).not.toMatch(/NaN|Infinity/)
  })

  it('names the next rule due, in days', () => {
    expect(render(boardRules)).toContain('aria-label="Next up: Budapest bérlet, Transport, expense 10 500 Ft, monthly, in 3 days"')
  })

  it('shows days for a plan that is next, and how far it has come', () => {
    const html = render([plan('Laptop', { nextDue: '2026-12-31', installmentPaid: 6, installmentTotal: 12 }), ...boardRules])
    expect(html).toContain('aria-label="Next up: Laptop, Shopping, expense 10 000 Ft, monthly, in 2 days, 6 of 12 paid"')
    expect(words(html)).toMatch(/Next up\|2\|days\|Laptop\|−10 000 Ft\|6 of 12 paid\|/)
  })
})

describe('the dial', () => {
  it('says how late a rule is, and keeps its own text colour on the blue tile', () => {
    const html = render([rule({ name: 'Power', category: 'Utilities', amount: 9_000, nextDue: '2026-12-27' }), ...boardRules])
    expect(words(html)).toMatch(/Next up\|Late\|by 2 days\|Power\|/)
    expect(html.match(/<button[^>]*Next up[^>]*>/)![0]).toContain('text-foreground')
  })

  it('offers a first rule when the filter has none', () => {
    expect(readFileSync('components/recurring/RecurringHero.tsx', 'utf8')).toContain('No {KIND[filter]} rules yet.')
  })
})

describe('a group\'s total', () => {
  const total = (withoutFx: number) => words(renderToStaticMarkup(h(GroupTotal, {
    anchor: 'HUF',
    group: { id: 'subscriptions', title: 'Subscriptions', rules: Array(3).fill(null), monthly: 4_000, foreign: withoutFx > 0, withoutFx } as unknown as RuleGroup,
  })))

  it('counts the rules it has no rate for, and never drops them silently', () => {
    expect(total(1)).toContain('1 without FX')
    expect(total(0)).not.toContain('without FX')
    expect(total(3)).toBe('|No rate|')
  })
})

describe('a group', () => {
  it('shows four rules, or three and how many more', () => {
    const more = (n: number) => render([...boardRules, ...Array.from({ length: n - 2 }, (_, i) => subscription(`Extra ${i}`))])
    expect(more(4)).not.toMatch(/\d+ more/)
    expect(more(4)).toContain('Extra 1')
    expect(more(5)).toContain('2 more')
    expect(more(5)).toContain('aria-label="Show all 5 rules in Subscriptions"')
  })

  it('has a switch for two groups, and a plain title for one', () => {
    expect(render(boardRules)).toContain('aria-label="Which group"')
    const one = render(without('Holiday', 'Emergency fund'))
    expect(one).not.toContain('aria-label="Which group"')
    expect(words(one)).toContain('|Subscriptions|')
  })

  it('asks which category holds subscriptions until it knows', () => {
    const html = render(boardRules, { subscriptionsId: null })
    expect(html).toContain('Which category holds your subscriptions?')
    expect(render(boardRules)).not.toContain('Which category holds')
  })

  it('says when a total is only about right', () => {
    expect(words(render(boardRules))).toContain('|≈ 3557 Ft|a month|≈ 42 684 Ft a year|')
  })
})

describe('installments', () => {
  it('gives each plan a tile with a part per payment', () => {
    const html = render([...without('MacBook installment'), plan('Laptop'), plan('Sofa', { installmentPaid: 2, installmentTotal: 5 })])
    const parts = [...html.matchAll(/data-parts="(\d+)"/g)].map((m) => m[1])
    expect(parts).toEqual(['3', '5'])
    expect(html).toContain('2 payments left')
    expect(html).toContain('20 000 Ft to go, ends 16 February')
    expect(html).toContain('3 payments left')
  })

  it('draws one bar when the parts would be too thin to see', () => {
    const html = render([...boardRules, plan('House', { installmentPaid: 12, installmentTotal: 120 })])
    expect(html).toContain('data-parts="120"')
    expect(html).toContain('width:10%')
    expect(html).toMatch(/ends 16 \w+ 2035/)
  })
})

it('says which rule has no rate, and never counts it as zero', () => {
  const html = render([...boardRules, rule({ name: 'Server', category: 'Utilities', amount: 5, currency: 'USD' })])
  expect(html).toContain('1 without FX')
  expect(html).toContain('No rate')
  expect(words(html)).not.toMatch(/\|(≈ )?0 Ft/)
})

it('offers the first rule when there are none', () => {
  const html = render([])
  expect(html).toContain('No recurring rules yet')
  expect(html).toContain('href="/settings/data"')
  expect(html).not.toContain('Net each month')
})

it('marks the coming days and names what is due for screen readers', () => {
  const html = render(boardRules)
  expect(html).toContain('aria-label="Next 7 days: Budapest bérlet in 3 days, Salary in 4 days, Emergency fund in 4 days, Gym membership in 5 days, Rent in 7 days"')
})

describe('archived rules', () => {
  const paused = rule({ name: 'Old gym', category: 'Healthcare', amount: 9_000, archived: true })
  const finished = rule({ name: 'Phone', category: 'Shopping', amount: 20_000, archived: true, installmentPaid: 12, installmentTotal: 12 })

  it('stay closed until asked for', () => {
    const html = render(boardRules, { archivedRules: [paused, finished] })
    expect(html).toContain('Archived · 2')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('Old gym')
  })

  it('can be opened and restored while paused, and neither once finished', () => {
    const html = plain(renderToStaticMarkup(h(ArchivedRules, { rules: [finished, paused], busy: false, onOpen() {}, onRestore() {}, startOpen: true })))
    const rows = html.match(/<li.*?<\/li>/g)!
    expect(rows[0]).toMatch(/<button[^>]*>Old gym<\/button>/)
    expect(rows[0]).toContain('aria-label="Restore Old gym"')
    expect(rows[0]).toContain('Monthly · Healthcare · paused')
    expect(rows[1]).not.toContain('<button')
    expect(rows[1]).toContain('12 of 12 paid')
    expect(rows[1]).toContain('Done')
  })

  it('offer nothing to archive in the sheet, and delete only without charges', () => {
    const form = readFileSync('components/recurring/RecurringForm.tsx', 'utf8')
    expect(form).toContain('saved && !(saved.archived && saved.hasTransactions) &&')
  })
})

it('lists a whole group in the shared sheet', () => {
  const sheet = readFileSync('components/recurring/AllRulesSheet.tsx', 'utf8')
  expect(sheet).toContain('<SheetHeader title={group.title} description={`${group.rules.length} rules`} />')
  expect(sheet).toContain("side={bottom ? 'bottom' : 'right'}")
})

it('puts the menus’ dot beside each rule due within 3 days, and no other', () => {
  const dots = (html: string) => html.match(/data-soon/g)?.length ?? 0
  const due = (name: string, nextDue: string) => rule({ name, category: 'Transport', amount: 1_000, nextDue })
  // Today is 29 December. One on the dial, one in a tile.
  expect(dots(render([due('Bus', '2026-12-31'), due('Train', '2027-01-01'), due('Tram', '2027-01-02')]))).toBe(2)
  // A late rule says so itself.
  expect(dots(render([due('Bus', '2026-12-28'), due('Tram', '2027-01-02')]))).toBe(0)
  // A rule in the group that is not showing marks its name in the switch.
  const hidden = rule({ name: 'Holiday', category: 'Savings', kind: 'SAVINGS', amount: 1_000, nextDue: '2026-12-31' })
  const html = render([due('Bus', '2026-12-29'), subscription('Music'), hidden])
  expect(html).toMatch(/Savings<i[^>]*data-soon/)
})
