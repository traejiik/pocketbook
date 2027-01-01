import { describe, expect, it } from 'vitest'
import {
  ledgerHeading, ledgerTotal, monthTitle, withSavedRow, spendingByCategory, trendDays, trendPath, trendSteps,
} from '@/lib/transactions/ledger'
import type { TxType } from '@/lib/transactions/type'

type Row = { date: string; type: TxType; value: number | null; category: { id: string; name: string; color: string } }
const food = { id: 'food', name: 'Groceries', color: '#FF8A65' }
const row = (day: number, type: TxType, value: number | null, category = food): Row =>
  ({ date: `2026-12-${String(day).padStart(2, '0')}`, type, value, category })
const value = (t: Row) => t.value
const plain = { category: null, type: 'all' as const, reviewing: false, query: '' }

describe('ledgerHeading', () => {
  it('names the figure after what is filtered, and Net when nothing is', () => {
    expect(ledgerHeading(plain)).toEqual({ label: 'Net', trend: 'Net Trend' })
    expect(ledgerHeading({ ...plain, type: 'EXPENSE' })).toEqual({ label: 'Expenses', trend: 'Expenses Trend' })
    expect(ledgerHeading({ ...plain, type: 'EXPENSE', category: 'Groceries' }))
      .toEqual({ label: 'Groceries', trend: 'Groceries Trend' })
  })

  it('adds the review filter and the search', () => {
    expect(ledgerHeading({ category: null, type: 'EXPENSE', reviewing: true, query: ' spar ' }))
      .toEqual({ label: 'Expenses · To review · “spar”', trend: 'Expenses Trend' })
    expect(ledgerHeading({ ...plain, query: 'spar' })).toEqual({ label: '“spar”', trend: 'Net Trend' })
  })
})

describe('withSavedRow', () => {
  type Row = { id: string; date: string; amount: number; currency: string; amountAnchor?: number | null }
  const old: Row = { id: 'a', date: '2026-11-10', amount: -10, amountAnchor: -3500, currency: 'USD' }

  it('keeps only rows of the month on the page', () => {
    // The 31st in a 30-day month would also break the trend line.
    expect(withSavedRow([old], { id: 'new', date: '2026-12-31', amount: -5, currency: 'HUF' }, '2026-11')).toEqual([old])
    expect(withSavedRow([old], { ...old, date: '2026-10-31' }, '2026-11')).toEqual([])
  })

  it('puts the row in its place, newest first', () => {
    const rows = withSavedRow([old], { id: 'new', date: '2026-11-20', amount: -5, currency: 'HUF' }, '2026-11')
    expect(rows.map((r) => r.id)).toEqual(['new', 'a'])
  })

  it('keeps an edited row at the rate it is locked to, unless its currency changes', () => {
    const edit: Row = { id: 'a', date: old.date, amount: -20, currency: 'USD' }
    expect(withSavedRow([old], edit, '2026-11')[0].amountAnchor).toBe(-7000)
    expect(withSavedRow([old], { ...edit, currency: 'EUR' }, '2026-11')[0].amountAnchor).toBeUndefined()
  })
})

describe('monthTitle', () => {
  it('adds the year only when it is not this one', () => {
    expect(monthTitle('2026-12', '2026-12-29')).toBe('December')
    expect(monthTitle('2026-12', '2027-01-01')).toBe('December 2026')
  })
})

describe('ledgerTotal', () => {
  it('nets income, expenses and savings', () => {
    const rows = [row(1, 'INCOME', 100), row(2, 'EXPENSE', -30), row(3, 'SAVINGS', -20)]
    expect(ledgerTotal(rows, value, false)).toEqual({ total: 50, missing: 0 })
  })

  it('counts savings alone as money put aside', () => {
    expect(ledgerTotal([row(3, 'SAVINGS', -20)], value, true).total).toBe(20)
    expect(ledgerTotal([row(3, 'SAVINGS', -20), row(4, 'WITHDRAWAL', 50)], value, true).total).toBe(-30)
    expect(Object.is(ledgerTotal([], value, true).total, 0)).toBe(true)
  })

  it('leaves a row without a rate out, and counts it', () => {
    expect(ledgerTotal([row(1, 'INCOME', 100), row(2, 'EXPENSE', null)], value, false)).toEqual({ total: 100, missing: 1 })
  })

  it('settles cents that do not add up exactly in binary', () => {
    expect(ledgerTotal([row(1, 'INCOME', 0.3), row(2, 'EXPENSE', -0.1), row(3, 'EXPENSE', -0.2)], value, false).total).toBe(0)
  })
})

describe('trendDays', () => {
  it('covers a past month whole and the current one up to today', () => {
    expect(trendDays('2026-11', '2026-12-29', [])).toEqual({ days: 30, length: 30 })
    expect(trendDays('2026-12', '2026-12-29', [row(3, 'EXPENSE', -1)])).toEqual({ days: 29, length: 31 })
    expect(trendDays('2028-02', '2028-06-01', [])).toEqual({ days: 29, length: 29 })
  })

  it('runs on to a row dated later than today', () => {
    expect(trendDays('2026-12', '2026-12-29', [row(31, 'EXPENSE', -1), row(3, 'EXPENSE', -1)])).toEqual({ days: 31, length: 31 })
  })

  it('ends a month ahead on its last row', () => {
    expect(trendDays('2026-12', '2026-11-20', [row(9, 'EXPENSE', -1)])).toEqual({ days: 9, length: 31 })
    expect(trendDays('2026-12', '2026-11-20', [])).toEqual({ days: 1, length: 31 })
  })
})

describe('trendSteps', () => {
  it('adds each day to the ones before it', () => {
    expect(trendSteps([row(4, 'EXPENSE', -30), row(2, 'INCOME', 100)], value, false, 4)).toEqual([0, 100, 100, 70])
  })

  it('always ends on the total', () => {
    const rows = [row(1, 'SAVINGS', -20.1), row(2, 'WITHDRAWAL', 50.2), row(9, 'EXPENSE', null), row(31, 'SAVINGS', -7.3)]
    for (const savings of [true, false]) {
      expect(trendSteps(rows, value, savings, 31).at(-1)).toBe(ledgerTotal(rows, value, savings).total)
    }
  })
})

describe('trendPath', () => {
  it('draws steps between the highest and lowest day, with the zero line', () => {
    const path = trendPath([0, 100, 100, 70], 4)
    expect(path.line).toBe('M0 56H0V56H75V4H150V4H225V19.6H300')
    expect(path.area).toBe(`${path.line}V56H0Z`)
    expect(path).toMatchObject({ zeroY: 56, dotX: 300, dotY: 19.6 })
  })

  it('stays flat on the zero line when nothing moved', () => {
    const path = trendPath([0, 0, 0], 31)
    expect(path.line).not.toContain('NaN')
    expect(path.dotY).toBe(path.zeroY)
  })

  it('keeps the zero line in the box when every day is below it', () => {
    const path = trendPath([-10, -40], 31)
    expect(path.zeroY).toBe(4)
    expect(path.dotY).toBe(56)
  })
})

describe('spendingByCategory', () => {
  it('adds up expenses only, most first, and leaves out rows without a rate', () => {
    const rent = { id: 'rent', name: 'Rent', color: '#FF6B6B' }
    expect(spendingByCategory([
      row(1, 'EXPENSE', -10), row(2, 'EXPENSE', -5), row(3, 'EXPENSE', -200, rent),
      row(4, 'INCOME', 900), row(5, 'SAVINGS', -50), row(6, 'EXPENSE', null),
    ], value)).toEqual([{ ...rent, value: 200 }, { ...food, value: 15 }])
  })
})
