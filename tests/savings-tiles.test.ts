import { describe, expect, it } from 'vitest'
import { fitPots } from '@/lib/savings/tiles'

/** Places tiles the way the browser does, and says whether every cell of every row is taken. */
function fills(cols: number, headline: boolean, items: [columns: number, rows: number][]): boolean {
  const rows: boolean[][] = []
  const at = (r: number) => (rows[r] ??= Array.from({ length: cols }, (_, c) => headline && r < 3 && c < 4))
  if (headline) for (let r = 0; r < 3; r++) at(r)
  let r = 0
  let c = 0
  for (const [w, h] of items) {
    for (;;) {
      if (c + w > cols) { r++; c = 0; continue }
      const cells = Array.from({ length: h }, (_, y) => at(r + y).slice(c, c + w)).flat()
      if (!cells.includes(true)) break
      c++
    }
    for (let y = 0; y < h; y++) at(r + y).fill(true, c, c + w)
    c += w
  }
  return rows.every((row) => !row.includes(false))
}

describe('fitPots', () => {
  it.each([
    [6, 2, 1, [2, 2, 1], [1, 1]],
    [6, 3, 0, [2, 2, 2], null],
    [6, 1, 0, [2], [2, 2]],
    [6, 5, 1, [2, 2, 2, 2, 2, 1], [1, 1]],
    [6, 4, 0, [2, 2, 2, 4], [2, 1]],
    [6, 1, 1, [2, 2], [2, 1]],
    [4, 2, 1, [2, 2, 2], [2, 1]],
    [4, 3, 1, [2, 2, 2, 2], null],
    [2, 2, 1, [2, 2, 1], [1, 1]],
    [2, 3, 0, [2, 2, 2], null],
    [2, 4, 0, [2, 2, 1, 1], null],
  ] as const)('%i columns, %i pots, %i jars', (cols, pots, jars, widths, add) => {
    expect(fitPots(cols, { pots, jars })).toMatchObject({ widths, add })
  })

  it('folds on phones only, from five', () => {
    expect(fitPots(2, { pots: 3, jars: 1 }).folds).toBe(false)
    expect(fitPots(2, { pots: 3, jars: 2 }).folds).toBe(true)
    expect(fitPots(6, { pots: 9, jars: 2 }).folds).toBe(false)
  })

  it('leaves no gap, for any number of pots and jars', () => {
    for (let pots = 0; pots <= 14; pots++) for (let jars = pots === 0 ? 1 : 0; jars <= 10; jars++) for (const cols of [6, 4, 2] as const) {
      const fit = fitPots(cols, { pots, jars })
      const tiles = fit.widths.map((w): [number, number] => [w, 1])
      const where = `${cols} columns, ${pots} pots, ${jars} jars`
      expect(fit.widths, where).toHaveLength(pots + jars)
      expect(fills(cols, cols === 6, fit.add ? [...tiles, fit.add] : tiles), where).toBe(true)
      if (fit.add) expect(fit.add[0], where).toBeLessThanOrEqual(2)
      if (fit.folds) expect(fills(cols, false, [...tiles.slice(0, 3), [1, 1]]), `${where}, folded`).toBe(true)
    }
  })
})
