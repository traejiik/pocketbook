import { describe, expect, it } from 'vitest'
import { boardRules, rule, TODAY } from './fixtures/recurring-board'
import { comingDays, comingSummary, dueRing, dueText, recurringOverview, ringOf, toOverviewRule, type RecurringFilter } from '@/lib/recurring/overview'
import type { SerialisedRule } from '@/lib/recurring/view-model'

const overview = (rules: SerialisedRule[], over: { filter?: RecurringFilter; subscriptionsId?: string | null } = {}) =>
  recurringOverview(rules, { filter: 'ALL', subscriptionsId: 'Subscriptions', anchor: 'HUF', today: TODAY, ...over })
const view = (filter: RecurringFilter) => overview(boardRules, { filter })
const named = (name: string) => boardRules.find((r) => r.name === name)!
const without = (...names: string[]) => boardRules.filter((r) => !names.includes(r.name))
const as = (r: SerialisedRule) => toOverviewRule(r, 'HUF', TODAY)

describe('each month', () => {
  it('adds up in the main currency, whatever the filter', () => {
    const all = view('ALL')
    expect(all).toMatchObject({ income: 800_000, savings: 150_000, withoutFx: 0 })
    expect(all.net).toBeCloseTo(800_000 - all.expenses - 150_000)
    expect(view('SAVINGS').net).toBe(all.net)
  })

  it('splits 40 blocks, whatever the amounts', () => {
    const onlyIncome = [named('Salary')]
    const overspent = [named('Salary'), { ...named('Rent'), amount: 900_000 }]
    for (const rules of [boardRules, without('Salary'), overspent, onlyIncome]) {
      const { shares } = overview(rules)
      expect(shares.reduce((n, s) => n + s.blocks, 0)).toBe(40)
      expect(shares.every((s) => s.blocks >= 0)).toBe(true)
    }
    expect(overview(overspent).shares[0]).toMatchObject({ name: 'Net', blocks: 0 })
    expect(overview([]).shares.every((s) => s.blocks === 0)).toBe(true)
  })

  it('lights the filter’s own share', () => {
    expect(view('ALL').shares.map((s) => s.lit)).toEqual([1, 0.5, 0.2])
    expect(view('SAVINGS').shares.map((s) => s.lit)).toEqual([0.16, 0.16, 1])
  })

  it('leaves out a rule without a rate, and says so where it belongs', () => {
    const rules = [...boardRules, rule({ name: 'Theatre pass', category: 'Entertainment', amount: 12, currency: 'GBP', anchorEquivalent: null })]
    expect(overview(rules)).toMatchObject({ withoutFx: 1, expenses: view('ALL').expenses })
    expect(overview(rules, { filter: 'INCOME' }).withoutFx).toBe(0)
  })
})

describe('where each rule goes', () => {
  it('puts every rule somewhere, and the next one on the dial', () => {
    const o = view('ALL')
    expect(o.lead?.name).toBe('Budapest bérlet')
    expect(o.groups.map((g) => [g.title, g.rules.length])).toEqual([['Subscriptions', 2], ['Savings', 2]])
    expect(o.plans.map((r) => r.name)).toEqual(['MacBook installment'])
    expect(o.singles.map((r) => r.name)).toEqual(['Salary', 'Gym membership', 'Rent', 'Water delivery', 'Phone plan', 'Travel insurance'])
    const seen = [o.lead!, ...o.singles, ...o.plans, ...o.groups.flatMap((g) => g.rules)].map((r) => r.id)
    expect(new Set(seen).size).toBe(boardRules.length)
  })

  it('shows one type at a time', () => {
    expect(view('INCOME')).toMatchObject({ groups: [], plans: [], singles: [], lead: { name: 'Salary' } })
    expect(view('SAVINGS').groups.map((g) => g.id)).toEqual(['savings'])
    expect(overview(without('Emergency fund', 'Holiday'), { filter: 'SAVINGS' })).toMatchObject({ lead: null, groups: [], singles: [] })
  })

  it('has no empty group', () => {
    expect(overview(without('Emergency fund', 'Holiday')).groups.map((g) => g.id)).toEqual(['subscriptions'])
    expect(overview(without('Netflix', 'Spotify')).groups.map((g) => g.id)).toEqual(['savings'])
    expect(overview([named('Salary'), named('Rent')]).groups).toEqual([])
  })

  it('keeps a plan in its own tile when it is the next one due', () => {
    const o = overview([{ ...named('MacBook installment'), nextDue: TODAY }, ...without('MacBook installment')])
    expect(o.lead?.name).toBe('MacBook installment')
    expect(o.plans).toHaveLength(1)
    expect(ringOf(o.lead!)).toMatchObject({ value: '6/12', unit: 'paid', fill: 0.5 })
    expect(dueRing(o.lead!)).toMatchObject({ value: 'Today', unit: '' })
  })

  it('counts a savings plan with the savings, and gives it a tile', () => {
    const o = overview([...boardRules, rule({ name: 'Car', category: 'Holiday', kind: 'SAVINGS', amount: 10_000, installmentPaid: 1, installmentTotal: 4 })])
    expect(o.groups.find((g) => g.id === 'savings')).toMatchObject({ monthly: 160_000 })
    expect(o.plans.map((r) => r.name)).toContain('Car')
  })

  it('an installment in the subscriptions category is not a subscription', () => {
    const o = overview([...boardRules, rule({ name: 'Course', category: 'Subscriptions', amount: 1, installmentPaid: 0, installmentTotal: 3 })])
    expect(o.groups[0].rules).toHaveLength(2)
  })
})

describe('asking for the subscriptions category', () => {
  it('offers the categories in use, most used first', () => {
    const extra = rule({ name: 'Tram', category: 'Transport', amount: 500 })
    expect(overview([...boardRules, extra], { subscriptionsId: null }).asking?.map((c) => c.name).slice(0, 2)).toEqual(['Transport', 'Subscriptions'])
  })

  it('asks only when there is something to pick', () => {
    expect(view('ALL').asking).toBeNull()
    expect(overview([named('Salary'), named('MacBook installment')], { subscriptionsId: null }).asking).toBeNull()
    expect(overview(boardRules, { subscriptionsId: null, filter: 'INCOME' }).asking).toBeNull()
  })
})

describe('coming up', () => {
  const weekly = (nextDue: string) => as(rule({ name: 'Cleaner', category: 'Rent', amount: 4_000, cycle: 'WEEKLY', anchorDay: null, nextDue }))

  it('marks each of a weekly rule’s days', () => {
    const days = comingDays([weekly('2026-12-30')], TODAY, 30)
    expect(days).toHaveLength(31)
    expect(days[0].date).toBe(TODAY)
    expect(days.filter((d) => d.rules.length).map((d) => d.date)).toEqual(['2026-12-30', '2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'])
    expect(comingSummary([weekly('2026-12-30')], 30)).toEqual({ total: 20_000, count: 5, withoutFx: 0 })
  })

  it('leaves out a late rule', () => {
    expect(comingDays([weekly('2026-12-27')], TODAY, 30).some((d) => d.rules.length)).toBe(false)
    expect(comingSummary([weekly('2026-12-27')], 30)).toEqual({ total: 0, count: 0, withoutFx: 0 })
  })

  it('counts charges without a rate beside the total', () => {
    expect(comingSummary([{ ...weekly('2026-12-30'), value: null }, as(named('Rent'))], 30)).toEqual({ total: 210_000, count: 6, withoutFx: 5 })
  })

  it.each([[-2, '2 days late'], [-1, '1 day late'], [0, 'today'], [1, 'tomorrow'], [9, 'in 9 days']])('%i days away', (n, text) => {
    expect(dueText(n)).toBe(text)
  })

  it('fills the ring as the day comes closer', () => {
    const near = dueRing(as(named('Budapest bérlet')))
    expect(near).toMatchObject({ value: '3', unit: 'days', soon: true })
    expect(near.fill).toBeCloseTo(1 - 3 / 31)
    expect(dueRing(as(named('Travel insurance')))).toMatchObject({ value: '75', soon: false })
    // The same 3 days as in the menus, so an amber number is one their dot stands for.
    expect(dueRing(weekly('2027-01-01'))).toMatchObject({ value: '3', soon: true })
    expect(dueRing(weekly('2027-01-02'))).toMatchObject({ value: '4', soon: false })
    expect(dueRing(weekly('2026-12-30'))).toMatchObject({ value: '1', unit: 'day' })
    expect(dueRing(weekly('2026-12-27'))).toMatchObject({ value: 'Late', fill: 1, soon: true })
  })
})
