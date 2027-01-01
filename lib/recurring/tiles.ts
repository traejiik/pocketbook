export type TileColumns = 6 | 4 | 2
export type TileCount = { group: boolean; singles: number; plans: number }
export type TileFit = {
  firstSingle: 1 | 2
  planWidths: number[]
  /** Columns left for the New rule tile. 0 is no tile. */
  add: number
  addRows: number
}

/**
 * How wide the last tiles on Recurring are, so no screen has a gap. The browser places
 * tiles in order and drops small ones back into holes (`grid-flow-dense`), but it never
 * stretches one. The fixed tiles come first: the headline (4 × 3, or 2 × 2 on phones),
 * Coming up (2 × 1) and the group (2 × 2). Then the single tiles, the plans and New rule,
 * which is what is counted out here.
 */
export function fitTiles(cols: TileColumns, { group, singles, plans }: TileCount): TileFit {
  // Rows that are only two wide, beside the fixed tiles.
  const side = cols === 6 ? (group ? 0 : 2) : cols === 4 ? 1 : 0
  let row = 0
  let left: number = side ? 2 : cols
  const width = () => (row < side ? 2 : cols)
  const take = (n: number) => {
    left -= n
    if (left === 0) {
      row++
      left = width()
    }
  }

  // Alone beside the headline, one single tile would leave a gap next to it.
  const firstSingle = side === 2 && singles === 1 ? 2 : 1
  for (let i = 0; i < singles; i++) take(i === 0 ? firstSingle : 1)

  // A plan is at least two wide, so New rule takes a last single cell.
  const hole = plans > 0 && left === 1
  if (hole) take(1)

  const planWidths: number[] = []
  for (let i = 0; i < plans; i++) {
    const last = i === plans - 1
    const w = last && hole ? left : last && left > 4 ? left - 2 : left === 3 ? 3 : 2
    planWidths.push(w)
    take(w)
  }

  if (hole) return { firstSingle, planWidths, add: 1, addRows: 1 }
  if (left === width() && row >= side) return { firstSingle, planWidths, add: 0, addRows: 1 }
  return { firstSingle, planWidths, add: left, addRows: row < side && left === 2 ? side - row : 1 }
}
