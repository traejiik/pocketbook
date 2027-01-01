import { describe, expect, it } from 'vitest'
import { isQuiet, monthChips, monthName, spendingRows, type DashboardMonth } from '@/lib/dashboard/months'

const cat = (name: string, value: number) => ({ categoryId: name.toLowerCase(), name, color: '#3FA66B', value })
const december: DashboardMonth = {
  key: '2026-12', income: 940_000, expense: 491_607, savings: 150_000, setAside: 0, net: 298_393,
  incomeUsedPct: 68, balance: 2_245_908, balanceNet: 298_393, unconvertible: 0, rows: 27,
  categories: [cat('Rent', 210_000), cat('Groceries', 86_900)],
}
const nothing = { ...december, income: 0, expense: 0, savings: 0, net: 0, incomeUsedPct: 0, categories: [], rows: 0 }
/** Amounts are grouped with no-break spaces. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')
const chips = (m: DashboardMonth, anchor = 'HUF') =>
  Object.fromEntries(Object.entries(monthChips(m, anchor)).map(([k, v]) => [k, plain(v)]))

describe('the words under the four figures', () => {
  it('reads the month against its income', () => {
    expect(chips(december)).toEqual({
      income: '68% used', expense: '52% of income', savings: '16% of income', net: '32% of income left',
    })
  })

  it('never divides by an income that is not there', () => {
    expect(chips({ ...nothing, rows: 1, expense: 5_000, net: -5_000 })).toEqual({
      income: 'No income yet', expense: 'No income yet', savings: 'No income yet', net: 'More out than in',
    })
    expect(JSON.stringify(chips({ ...nothing, rows: 1, savings: -5_000, net: 5_000 }))).not.toMatch(/NaN|Infinity/)
  })

  it('says nothing has happened yet', () => {
    expect(isQuiet(nothing)).toBe(true)
    expect(new Set(Object.values(chips(nothing)))).toEqual(new Set(['Nothing yet']))
  })

  it('explains money moved into or out of a jar under Net', () => {
    expect(chips({ ...december, setAside: 20_000 }).net).toBe('20 000 Ft into jars')
    expect(chips({ ...december, setAside: -20_000 }).net).toBe('20 000 Ft out of jars')
    const onlyJar = { ...nothing, rows: 1, setAside: 20_000, net: -20_000 }
    expect(isQuiet(onlyJar)).toBe(false)
    expect(chips(onlyJar).net).toBe('20 000 Ft into jars')
  })

  it('keeps the cents of a jar in a currency that has them, so the figures add up', () => {
    expect(monthChips({ ...december, setAside: 12.5 }, 'EUR').net).toBe('€12.50 into jars')
  })

  it('is not quiet when there are rows, even if they come to nothing or have no rate', () => {
    expect(isQuiet({ ...nothing, rows: 1, unconvertible: 1 })).toBe(false)
    expect(isQuiet(nothing)).toBe(true)
  })

  it('does not call money taken out of savings a share of income', () => {
    expect(chips({ ...december, savings: -30_000 }).savings).toBe('More taken out')
  })

  it('names the month from its key', () => {
    expect(monthName('2026-12')).toBe('December')
    expect(monthName('2027-01')).toBe('January')
  })
})

describe('the spending rows', () => {
  const november = (...categories: DashboardMonth['categories']) => ({ ...december, key: '2026-11', categories })
  const seven = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => cat(n, 700 - i * 100))

  it('shows four categories and the others together', () => {
    const rows = spendingRows({ ...december, expense: 2_800, categories: seven }, null, 'HUF')
    expect(rows.map((r) => r.name)).toEqual(['A', 'B', 'C', 'D', '3 others'])
    expect(rows.at(-1)).toMatchObject({ color: null, value: 600, share: 21 })
    expect(rows[0].share).toBe(25)
  })

  it('shows all five rather than “1 other”', () => {
    const rows = spendingRows({ ...december, categories: seven.slice(0, 5) }, null, 'HUF')
    expect(rows.map((r) => r.name)).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it('says how each one moved', () => {
    const changeOf = (value: number, before: number, anchor = 'HUF') =>
      plain(spendingRows({ ...december, categories: [cat('Rent', value)] }, november(cat('Rent', before)), anchor)[0].change)
    expect(changeOf(22_000, 10_000)).toBe('+12 000 Ft on November')
    expect(changeOf(10_000, 22_000)).toBe('−12 000 Ft on November')
    expect(changeOf(10_000, 10_000)).toBe('Same as November')
    expect(changeOf(20, 7.5, 'EUR')).toBe('+€12.50 on November')
    expect(spendingRows(december, null, 'HUF')[0].change).toBe('First month shown')
  })

  it('compares the others with the same categories', () => {
    const before = november(...seven.map((c) => ({ ...c, value: 100 })))
    const rows = spendingRows({ ...december, expense: 2_800, categories: seven }, before, 'HUF')
    expect(plain(rows.at(-1)!.change)).toBe('+300 Ft on November')
  })

  it('has no rows without expenses', () => {
    expect(spendingRows(nothing, null, 'HUF')).toEqual([])
  })
})
