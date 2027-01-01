import { describe, expect, it } from 'vitest'
import { buildSavingsSummary, type SavingsPot } from '@/lib/savings/summary'
import { savingsScope, yearColumns, yearHeadline, type SavingsMovement } from '@/lib/savings/year'

const THIS = '2026-12'
const pot = (id: string, name: string, includeInSavings = true): SavingsPot =>
  ({ id, name, color: '#5fb3a1', includeInSavings, balance: 0, share: 0, thisMonth: 0, deposited: 0, withdrawn: 0 })
const pots = [pot('emergency', 'Emergency fund'), pot('travel', 'Travel'), pot('coins', 'Coin jar', false)]
const move = (date: string, categoryId: string, anchorAmount: number | null, type: SavingsMovement['type'] = 'SAVINGS'): SavingsMovement =>
  ({ id: date + categoryId, date, categoryId, anchorAmount, type, description: 'Deposit', note: null, amount: anchorAmount ?? 1, currency: 'HUF', original: null })
const all = [
  move('2026-12-20', 'coins', 500),
  move('2026-12-02', 'emergency', 100_000),
  move('2026-06-10', 'travel', 300_000, 'WITHDRAWAL'),
  move('2026-05-10', 'travel', 400_000),
]
const scope = (chosen: string | null, rows = all, list = pots) => savingsScope(rows, list, chosen, THIS, 'HUF')

/** Amounts hold no-break spaces. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

describe('savingsScope', () => {
  it('leaves jars out of the total, and gives a jar its own', () => {
    expect(scope(null)).toMatchObject({ name: 'Total saved', total: 200_000 })
    expect(scope(null).items.get(THIS)!.map((m) => m.categoryId)).toEqual(['emergency'])
    expect(scope('coins')).toMatchObject({ name: 'Coin jar', total: 500 })
    expect(scope('travel')).toMatchObject({ name: 'Travel', total: 100_000 })
  })

  it('adds jars up when there is nothing else', () => {
    expect(scope(null, [all[0]], [pots[2]])).toMatchObject({ name: 'All pots', total: 500 })
  })

  it('agrees with the figures the Dashboard shows', () => {
    const groups = all.map((m) => ({ month: m.date.slice(0, 7), categoryId: m.categoryId, type: m.type, amount: m.anchorAmount, n: 1 }))
    const summary = buildSavingsSummary(groups, pots, THIS, 'HUF')
    expect(scope(null).total).toBe(summary.total)
    expect(scope(null).months).toEqual(summary.months)
    for (const p of summary.pots) expect(scope(p.id).total).toBe(p.balance)
  })

  it('keeps a row without a rate in the list and out of the figures', () => {
    const s = scope(null, [move('2026-12-21', 'travel', null), ...all])
    expect(s.total).toBe(200_000)
    expect(s.items.get(THIS)).toHaveLength(2)
  })

  it('lists a month that holds only a row without a rate', () => {
    const s = scope(null, [move('2025-03-01', 'travel', null), ...all])
    expect(s.items.has('2025-03')).toBe(true)
    expect(s.months.find((m) => m.month === '2025-03')).toEqual({ month: '2025-03', in: 0, out: 0, net: 0, totalAfter: 0 })
  })

  it('keeps cents, without adding up their rounding errors', () => {
    const cents = [move('2026-10-01', 'travel', 0.1), move('2026-11-01', 'travel', 0.2), move('2026-12-01', 'travel', 10.25)]
    const s = savingsScope(cents, pots, null, THIS, 'EUR')
    expect(s.total).toBe(10.55)
    expect(s.months.map((m) => m.totalAfter)).toEqual([0.1, 0.3, 10.55])
  })
})

describe('yearColumns', () => {
  it('has twelve, and carries the total across quiet months', () => {
    const columns = yearColumns(scope(null), THIS)
    expect(columns).toHaveLength(12)
    expect([columns[0].month, columns[11].month]).toEqual(['2026-01', THIS])
    expect(columns.map((c) => c.after)).toEqual([0, 0, 0, 0, 400_000, 100_000, 100_000, 100_000, 100_000, 100_000, 100_000, 200_000])
    expect(columns.map((c) => c.height).slice(0, 6)).toEqual([3, 3, 3, 3, 100, 25])
    expect(columns[5].net).toBe(-300_000)
  })

  it('starts from what was saved before the year', () => {
    expect(yearColumns(scope(null, [move('2024-02-01', 'travel', 70_000)]), THIS)[0]).toMatchObject({ month: '2026-01', after: 70_000, net: 0, height: 100 })
  })

  it('is flat with nothing saved, and below zero', () => {
    expect(new Set(yearColumns(scope(null, []), THIS).map((c) => c.height))).toEqual(new Set([3]))
    expect(yearColumns(scope('travel', [all[2]]), THIS).at(-1)).toMatchObject({ after: -300_000, height: 3 })
  })

  it('counts a deposit from a later month in the total and the last column', () => {
    const later = scope(null, [move('2027-02-01', 'emergency', 50_000), ...all])
    expect(later.total).toBe(250_000)
    expect(yearColumns(later, THIS).at(-1)).toMatchObject({ month: THIS, after: 250_000, net: 100_000 })
  })
})

describe('yearHeadline', () => {
  it.each([
    [null, THIS, 'Total saved', 200_000, '+100 000 Ft this month'],
    [null, '2026-06', 'Total saved, end of June', 100_000, '−300 000 Ft in June'],
    [null, '2026-09', 'Total saved, end of September', 100_000, 'No change in September'],
    ['travel', THIS, 'Travel', 100_000, 'No change this month'],
    ['travel', '2026-05', 'Travel, end of May', 400_000, '+400 000 Ft in May'],
  ])('%s in %s', (chosen, month, label, figure, change) => {
    const headline = yearHeadline(yearColumns(scope(chosen), THIS), scope(chosen).name, month, 'HUF')
    expect({ ...headline, change: plain(headline.change) }).toEqual({ label, figure, change })
  })
})
