export type PotFit = {
  /** Columns each tile takes: pots first, then jars. */
  widths: number[]
  /** New pot's columns and rows. Null is a slim button under the tiles. */
  add: [columns: number, rows: number] | null
  /** Phones with more than four: show three, then "N more". */
  folds: boolean
}

const odd = (n: number) => n % 2 === 1

/**
 * How wide the pot tiles are, so no row has a gap. Six columns sit beside a headline of
 * 4 × 3, which leaves three rows of two. Tablets have four columns and phones two, both
 * under the headline. The browser places the tiles in order; only the widths come from here.
 */
export function fitPots(cols: 6 | 4 | 2, { pots, jars }: { pots: number; jars: number }): PotFit {
  const n = pots + jars

  if (cols === 2) {
    const folds = n > 4
    const widths = Array.from({ length: n }, (_, i) => ((pots > 3 || folds ? i < 2 : i < pots) ? 2 : 1))
    return { widths, folds, add: odd(widths.filter((w) => w === 1).length) ? [1, 1] : null }
  }
  if (cols === 4) return { widths: Array<number>(n).fill(2), folds: false, add: odd(n) ? [2, 1] : null }

  const widths = [...Array<number>(pots).fill(2), ...Array<number>(jars).fill(1)]
  let used = 2 * pots + jars
  // A jar that would sit alone in a row of two, with more such rows below it.
  if (odd(used) && used < 5) {
    widths[n - 1] = 2
    used++
  }
  if (used < 6) return { widths, folds: false, add: odd(used) ? [1, 1] : [2, (6 - used) / 2] }

  let left = (6 - (used % 6)) % 6
  if (left > 2) {
    widths[n - 1] += left - 2
    left = 2
  }
  return { widths, folds: false, add: left > 0 ? [left, 1] : null }
}
