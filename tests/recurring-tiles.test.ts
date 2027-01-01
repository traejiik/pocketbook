import { describe, expect, it } from 'vitest'
import { fitTiles, type TileCount } from '@/lib/recurring/tiles'

type Tile = [id: string, width: number, height: number]

/** What a grid with `grid-auto-flow: dense` does: each tile takes the first free spot, row by row. */
function place(cols: number, tiles: Tile[]) {
  const grid: string[][] = []
  for (const [id, w, h] of tiles) {
    for (let i = 0; ; i++) {
      const y = Math.floor(i / cols)
      const x = i % cols
      const cells = Array.from({ length: w * h }, (_, n) => [y + Math.floor(n / w), x + (n % w)])
      if (x + w > cols || cells.some(([r, c]) => grid[r]?.[c])) continue
      for (const [r, c] of cells) (grid[r] ??= [])[c] = id
      break
    }
  }
  return grid
}

function tilesOf(cols: number, n: TileCount, fit: ReturnType<typeof fitTiles>): Tile[] {
  return [
    ['headline', cols === 2 ? 2 : 4, cols === 2 ? 2 : 3],
    ['coming', 2, 1],
    ...(n.group ? [['group', 2, 2] as Tile] : []),
    ...Array.from({ length: n.singles }, (_, i): Tile => [`single ${i}`, i ? 1 : fit.firstSingle, 1]),
    ...fit.planWidths.map((w, i): Tile => [`plan ${i}`, w, 1]),
    ...(fit.add ? [['new', fit.add, fit.addRows] as Tile] : []),
  ]
}

describe('tile widths', () => {
  it('never leave a hole', () => {
    for (const cols of [6, 4, 2] as const) {
      for (const group of [true, false]) {
        for (let singles = 0; singles <= 14; singles++) {
          for (let plans = 0; plans <= 6; plans++) {
            const n = { group, singles, plans }
            const fit = fitTiles(cols, n)
            const grid = place(cols, tilesOf(cols, n, fit))
            const holes = grid.flatMap((row) => Array.from({ length: cols }, (_, x) => row[x])).filter((id) => !id).length
            expect(holes, `${cols} columns, ${JSON.stringify(n)}`).toBe(0)
            expect(fit.planWidths).toHaveLength(plans)
            expect(fit.planWidths.every((w) => w >= 2 && w <= cols)).toBe(true)
          }
        }
      }
    }
  })

  it('match the boards', () => {
    expect(fitTiles(6, { group: true, singles: 6, plans: 1 })).toMatchObject({ planWidths: [4], add: 2 })
    expect(fitTiles(6, { group: true, singles: 6, plans: 2 })).toMatchObject({ planWidths: [2, 2], add: 2 })
    expect(fitTiles(4, { group: true, singles: 6, plans: 2 })).toMatchObject({ planWidths: [2, 2], add: 0 })
    expect(fitTiles(2, { group: true, singles: 6, plans: 1 })).toMatchObject({ planWidths: [2], add: 0 })
  })
})
