import { describe, expect, it } from 'vitest'
import { readFacts, type InsightFacts } from '@/lib/insights/facts'
import { periodFor } from '@/lib/insights/period'
import { adviceOf, barsOf, biggestOf, cardTexts, markText, monthLimits, openingMonth, tileOf, type InsightNote } from '@/lib/insights/view'

const facts: InsightFacts = {
  v: 1,
  anchor: 'HUF',
  headline: { id: 'g', name: 'Groceries', value: 72_100, prevValue: 33_900, largest: { description: 'Spar weekly shop', amount: 16_200 } },
  quiet: null,
  also: { id: 'e', name: 'Eating Out' },
  action: { kind: 'watch', categoryId: 'g', category: 'Groceries', value: 72_100, prevValue: 33_900 },
}
const quiet: InsightFacts = {
  ...facts,
  headline: null,
  also: null,
  quiet: { expense: 400_000, prevExpense: 410_000, biggest: { id: 'r', name: 'Rent', value: 210_000 } },
  action: { kind: 'no-change', categoryId: 'r', category: 'Rent', value: 210_000 },
}
const gap = (over: Partial<Extract<InsightFacts['action'], { kind: 'close-gap' }>>) => ({
  kind: 'close-gap' as const, verdict: 'deficit' as const, gap: 1, categoryId: 'g', category: 'Groceries', value: 1, prevValue: 1,
  rose: false, purchase: null, renewal: null, ...over,
})
const note = (coversTo: string, over: Partial<InsightNote> = {}): InsightNote => ({
  id: coversTo, month: coversTo.slice(0, 7), coversTo, content: 'A.\n\nB.\n\nC.', facts, feedback: null, ...over,
})
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

describe('the advice', () => {
  const renewal = { name: 'Gym membership', amount: 1, dueOn: '2027-01-03' }
  it.each([
    [{ kind: 'watch', categoryId: 'g', category: 'Groceries', value: 1, prevValue: 1 }, 'Watch Groceries', 'watch', null, 'g'],
    [{ kind: 'leave-alone', description: 'Sofa', amount: 1 }, 'Leave Groceries alone', 'leave', null, 'g'],
    [{ kind: 'renewal', ...renewal }, 'Decide on Gym membership', 'renewal', '3', 'g'],
    [{ kind: 'no-change', categoryId: 'r', category: 'Rent', value: 1 }, 'Change nothing', 'level', null, 'g'],
    [gap({ rose: true }), 'Bring Groceries down', 'over', null, 'g'],
    [gap({}), 'Trim Groceries', 'over', null, 'g'],
    [gap({ verdict: 'tight' }), 'Keep Groceries steady', 'tight', null, 'g'],
    [gap({ rose: true, purchase: { description: 'Sofa', amount: 1 } }), 'Hold off on one-offs', 'over', null, 'g'],
    [gap({ renewal }), 'Decide on Gym membership', 'renewal', '3', 'g'],
    [gap({ categoryId: null, category: null }), 'Trim day-to-day spending', 'over', null, null],
  ] as const)('%#', (action, title, picture, day, categoryId) => {
    const all = { ...facts, action } as InsightFacts
    expect(readFacts(all)).not.toBeNull()
    expect(adviceOf(all)).toEqual({ title, picture, day, categoryId })
  })
  it('has no category of its own in a quiet month', () => {
    expect(adviceOf(quiet)).toEqual({ title: 'Change nothing', picture: 'level', day: null, categoryId: null })
  })
})

describe('the texts', () => {
  it('splits a saved note into its cards', () => {
    expect(cardTexts(note('2027-01-10'))).toEqual(['A.', 'B.', 'C.'])
  })
  it('shows a note without facts, or one that is damaged, as text', () => {
    expect(cardTexts({ content: 'A.\n\nB.\n\nC.', facts: null })).toBeNull()
    expect(cardTexts({ content: 'A.', facts })).toBeNull()
  })
  it('marks amounts, and names with their category', () => {
    expect(markText('Groceries: 72 100 Ft, up.', facts)).toEqual([
      { text: 'Groceries', category: 'g' }, { text: ': ' }, { text: '72 100 Ft', bold: true }, { text: ', up.' },
    ])
    expect(markText('€1,204.50 on Eating Out', facts)).toEqual([{ text: '€1,204.50', bold: true }, { text: ' on ' }, { text: 'Eating Out', category: 'e' }])
  })
  it('marks no part of a word, and no names it was not given', () => {
    const car = { ...facts, headline: { ...facts.headline!, name: 'Car' } }
    expect(markText('Cards, Oscar and Car.', car)).toEqual([{ text: 'Cards, Oscar and ' }, { text: 'Car', category: 'g' }, { text: '.' }])
    expect(markText('Groceries.', null)).toEqual([{ text: 'Groceries.' }])
  })
  it('takes a name as it is written, symbols and all', () => {
    const odd = { ...facts, headline: { ...facts.headline!, name: 'Food (out) + more' } }
    expect(markText('On Food (out) + more.', odd)[1]).toEqual({ text: 'Food (out) + more', category: 'g' })
  })
})

describe('the figures', () => {
  const ten = periodFor('2027-01-10')
  const bars = (f: InsightFacts, to = '2027-01-10') => {
    const b = barsOf(f, periodFor(to))
    return [b.label, plain(b.from.text), b.from.short, b.from.height, plain(b.to.text), b.to.short, b.to.height]
  }
  const headline = (value: number, prevValue: number, largest = facts.headline!.largest): InsightFacts => ({ ...facts, headline: { ...facts.headline!, value, prevValue, largest } })

  it('draws the taller bar full and never one that cannot be seen', () => {
    expect(bars(headline(70_000, 25_200))).toEqual(['Groceries', '25 200 Ft', '1–10 Dec', 36, '70 000 Ft', '1–10 Jan', 100])
    expect(bars(headline(49_900, 0))[3]).toBe(3)
    expect(bars(headline(0, 49_900))[6]).toBe(3)
    expect(bars(headline(1, 1), '2026-11-30').filter((_, i) => i === 2 || i === 5)).toEqual(['October', 'November'])
  })
  it('compares all expenses in a quiet month', () => {
    expect(bars(quiet).slice(0, 4)).toEqual(['Expenses', '410 000 Ft', '1–10 Dec', 100])
  })
  it('shows the largest expense and its share', () => {
    const big = biggestOf(headline(70_000, 24_900, { description: 'MacBook instalment', amount: 38_000 }), ten)
    expect({ ...big, amount: plain(big.amount) }).toEqual({
      heading: 'Biggest in Groceries', name: 'MacBook instalment', amount: '38 000 Ft', share: 54, of: '54% of Groceries', categoryId: 'g',
    })
  })
  it('says so when a category has nothing in it now', () => {
    const big = biggestOf(headline(0, 49_900, null), ten)
    expect([big.heading, big.name, plain(big.amount), big.share, plain(big.of)]).toEqual(['Nothing in Groceries', '1–10 Dec', '49 900 Ft', 0, 'None in 1–10 Jan'])
  })
  it('shows the largest category in a quiet month', () => {
    const big = biggestOf(quiet, ten)
    expect([big.heading, big.name, plain(big.amount), big.share, big.of, big.categoryId]).toEqual(['Largest category', 'Rent', '210 000 Ft', 53, '53% of expenses', 'r'])
  })
  it('keeps the currency it was written in', () => {
    expect(biggestOf({ ...facts, anchor: 'EUR' }, ten).amount).toContain('€')
  })
})

describe('the tiles', () => {
  const tile = (n: InsightNote) => {
    const t = tileOf(n)
    return [t.day, plain(t.line), plain(t.short), t.category?.id ?? null]
  }
  it('say the day and what moved', () => {
    expect(tile(note('2027-01-10'))).toEqual(['10 Jan', 'Groceries +38 200 Ft', '+38 200 Ft', 'g'])
    const large = { ...facts, headline: { ...facts.headline!, value: 1_204_500, prevValue: 0 } }
    expect(tile(note('2027-01-10', { facts: large }))).toEqual(['10 Jan', 'Groceries +1 204 500 Ft', '+1.2M', 'g'])
    expect(tile(note('2027-01-31', { facts: quiet }))).toEqual(['31 Jan', 'Nothing moved much', 'No change', null])
    expect(tile(note('2026-09-30', { facts: null }))).toEqual(['30 Sep', 'Note', 'Note', null])
  })
})

describe('the months', () => {
  it('opens on the newest check-in, or on the newest month with something in it', () => {
    expect(openingMonth([note('2026-12-31'), note('2026-11-30')], '2027-01', '2027-01-01')).toBe('2026-12')
    expect(openingMonth([], '2026-08', '2027-01-01')).toBe('2026-08')
    expect(openingMonth([], null, '2027-01-01')).toBe('2027-01')
    // A transaction dated ahead.
    expect(openingMonth([], '2027-03', '2027-01-01')).toBe('2027-01')
  })
  it('goes from the first transaction or note to this month', () => {
    expect(monthLimits([note('2026-03-31')], '2026-06', '2027-01-10')).toEqual({ first: '2026-03', last: '2027-01' })
    expect(monthLimits([], '2026-06', '2027-01-10')).toEqual({ first: '2026-06', last: '2027-01' })
    expect(monthLimits([], null, '2027-01-10')).toEqual({ first: '2027-01', last: '2027-01' })
    expect(monthLimits([], '2027-02', '2027-01-10')).toEqual({ first: '2027-01', last: '2027-01' })
  })
})
