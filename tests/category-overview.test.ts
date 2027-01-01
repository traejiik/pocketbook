import { describe, expect, it } from 'vitest'
import { categoryDrawers, categoryHighlights } from '@/lib/categories/overview'
import { lastCheckPoint } from '@/lib/checkpoints'
import { category, did } from './fixtures/categories-board'

const rent = category('Rent')
const shopping = category('Shopping')
const drawer = (kind: string, ...args: Parameters<typeof categoryDrawers>) => categoryDrawers(...args).find((d) => d.kind === kind)!

describe('categoryDrawers', () => {
  it('adds up this month and the two before, and leaves older ones out', () => {
    const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((m) => did('Rent', m, 210_000))
    expect(categoryDrawers([rent], months, '2026-12').map((d) => d.kind)).toEqual(['EXPENSE', 'INCOME', 'SAVINGS'])
    expect(drawer('EXPENSE', [rent], months, '2026-12')).toMatchObject({ total: 630_000, missing: 0, rows: [{ total: 630_000, count: 3 }] })
  })

  it('counts all three parts of a month', () => {
    expect(drawer('EXPENSE', [rent], [did('Rent', '2026-12', [1, 2, 3])], '2026-12').total).toBe(6)
  })

  it('jars have a row and are not in the Savings total', () => {
    const jar = category('Coin jar', 'SAVINGS', { includeInSavings: false })
    const savings = drawer('SAVINGS', [jar, category('Emergency', 'SAVINGS')], [did('Coin jar', '2026-12', 5_000), did('Emergency', '2026-12', 450_000)], '2026-12')
    expect(savings.total).toBe(450_000)
    expect(savings.rows.map((r) => [r.category.name, r.total])).toEqual([['Emergency', 450_000], ['Coin jar', 5_000]])
  })

  it('more withdrawn than saved is below zero, and still before a pot nothing happened in', () => {
    const savings = drawer('SAVINGS', [category('Attic', 'SAVINGS'), category('Travel', 'SAVINGS')], [did('Travel', '2026-12', [30_000, -50_000, 0], 2)], '2026-12')
    expect(savings.total).toBe(-20_000)
    expect(savings.rows.map((r) => r.category.name)).toEqual(['Travel', 'Attic'])
  })

  it('a row without a rate is counted, not added', () => {
    expect(drawer('EXPENSE', [rent], [did('Rent', '2026-12', 1_000, 2, 1)], '2026-12')).toMatchObject({ total: 1_000, missing: 1, rows: [{ count: 2, missing: 1 }] })
  })

  it('goes by amount, then by name, with nothing last', () => {
    const names = ['Zoo', 'Books', 'Art', 'Gym']
    const months = [did('Zoo', '2026-12', 50), did('Gym', '2026-12', 50)]
    expect(drawer('EXPENSE', names.map((n) => category(n)), months, '2026-12').rows.map((r) => r.category.name)).toEqual(['Gym', 'Zoo', 'Art', 'Books'])
  })

  it('does not show a rounding error as money', () => {
    expect(drawer('EXPENSE', [rent], [did('Rent', '2026-12', [0.1, 0.2, -0.3], 3)], '2026-12').total).toBe(0)
  })
})

describe('lastCheckPoint', () => {
  it.each([
    ['2027-01-01', '2026-12', 3], ['2027-01-10', '2026-12', 3], ['2027-01-11', '2027-01', 1], ['2027-01-20', '2027-01', 1],
    ['2027-01-21', '2027-01', 2], ['2027-01-31', '2027-01', 2], ['2027-03-01', '2027-02', 3],
  ])('on %s is %s, %i', (today, month, parts) => expect(lastCheckPoint(today)).toEqual({ month, parts }))
})

describe('same every month', () => {
  const steady = (...amounts: number[]) =>
    categoryHighlights([rent], amounts.map((a, i) => did('Rent', ['2026-09', '2026-10', '2026-11'][i], a)), '2026-12-15').steady
  it.each([
    [[210_000, 210_000, 210_000], [{ each: 210_000, exact: true }]],
    [[45_200, 46_800, 47_700], [{ exact: false }]],
    [[45_000, 46_500, 48_000], []], // 3.2% from the average
    [[0, 210_000, 210_000], []],
    [[210_000, 210_000], []],
  ])('%j', (amounts, expected) => {
    const found = steady(...amounts)
    expect(found).toHaveLength(expected.length)
    expect(found).toMatchObject(expected)
  })

  it('shows the two largest, and ignores this month', () => {
    const categories = ['A', 'B', 'C'].map((n) => category(n))
    const months = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [did('A', m, 100), did('B', m, 300), did('C', m, 200)])
    const found = categoryHighlights(categories, [...months, did('B', '2026-12', 9_000)], '2026-12-15').steady
    expect(found.map((s) => s.category.name)).toEqual(['B', 'C'])
  })

  it('needs a rate for every row', () => {
    const months = ['2026-09', '2026-10', '2026-11'].map((m, i) => did('Rent', m, 100, 1, i === 1 ? 1 : 0))
    expect(categoryHighlights([rent], months, '2026-12-15').steady).toEqual([])
  })
})

describe('the check point', () => {
  // [1st to 10th, 11th to 20th, the rest, transactions] for the three months before, and the one looked at.
  type Month = [number, number, number, number]
  const unusual = (months: Month[], parts: 1 | 2 | 3) => {
    const today = { 1: '2026-12-11', 2: '2026-12-21', 3: '2027-01-05' }[parts]
    const rows = months.flatMap(([a, b, c, n], i) => (n > 0 ? [did('Shopping', ['2026-09', '2026-10', '2026-11', '2026-12'][i], [a, b, c], n)] : []))
    return categoryHighlights([shopping], rows, today).unusual
  }
  const usual: Month[] = [[20_000, 15_000, 10_000, 3], [25_000, 0, 20_000, 3], [15_000, 20_000, 5_000, 3]]
  const bill: Month[] = [[0, 40_000, 0, 1], [0, 46_000, 0, 1], [0, 52_000, 0, 1]]
  it.each<[string, Month[], 1 | 2 | 3, number | null]>([
    ['more by the 10th', [...usual, [49_000, 0, 0, 2]], 1, 29_000],
    ['nothing spent by the 10th', [...usual, [0, 0, 0, 0]], 1, -20_000],
    ['a bill paid early', [...bill, [47_000, 0, 0, 1]], 1, null],
    ['a bill that went up, at the end of the month', [...bill, [0, 70_000, 0, 1]], 3, 24_000],
    ['close to usual', [...usual, [21_000, 0, 0, 1]], 1, null],
    ['a new category', [[0, 0, 0, 0], [0, 0, 0, 0], [30_000, 0, 0, 4], [60_000, 0, 0, 4]], 1, null],
    ['never before the 10th, and not now', [[0, 9, 0, 2], [0, 9, 0, 2], [0, 9, 0, 2], [0, 9, 0, 2]], 1, null],
  ])('%s', (_, months, parts, by) => {
    const found = unusual(months, parts)
    expect(found && found.now - found.usual).toBe(by)
  })

  it('takes the largest difference, up or down', () => {
    const before = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [did('Shopping', m, 20_000, 3), did('Rent', m, 90_000, 2)])
    const found = categoryHighlights([shopping, rent], [...before, did('Shopping', '2026-12', 49_000), did('Rent', '2026-12', 30_000)], '2026-12-12').unusual
    expect(found).toMatchObject({ category: { name: 'Rent' }, usual: 90_000, now: 30_000, point: { month: '2026-12', parts: 1 } })
  })

  it('leaves out a category with a missing rate in any month it looks at', () => {
    for (const bad of ['2026-09', '2026-12']) {
      const months = ['2026-09', '2026-10', '2026-11', '2026-12'].map((m, i) => did('Shopping', m, i === 3 ? 90_000 : 20_000, 3, m === bad ? 1 : 0))
      expect(categoryHighlights([shopping], months, '2026-12-12').unusual, bad).toBeNull()
    }
  })
})

describe('used most', () => {
  it('needs two, and a tie goes to the larger amount', () => {
    const used = (...months: Parameters<typeof categoryHighlights>[1]) => categoryHighlights([rent, shopping], months, '2026-12-15').used
    expect(used(did('Rent', '2026-12', 9_000))).toBeNull()
    expect(used(did('Rent', '2026-12', 9_000, 2), did('Shopping', '2026-11', 10_000, 2))).toMatchObject({ category: { name: 'Shopping' }, count: 2 })
    expect(used(did('Rent', '2026-12', 1, 3), did('Shopping', '2026-09', 1, 50))).toMatchObject({ category: { name: 'Rent' }, count: 3 })
  })
})

it('income and savings are never highlights', () => {
  const months = ['2026-09', '2026-10', '2026-11', '2026-12'].flatMap((m, i) => [did('Salary', m, 800_000 * (i + 1), 9), did('Pot', m, 50_000, 9)])
  expect(categoryHighlights([category('Salary', 'INCOME'), category('Pot', 'SAVINGS')], months, '2026-12-15')).toEqual({ used: null, unusual: null, steady: [] })
})
