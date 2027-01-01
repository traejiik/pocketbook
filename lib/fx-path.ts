// Finding a rate among the stored pairs. Pure, so the server and its tests share it.

export type RateRow = { from: string; to: string; rate: number; mode: 'AUTO' | 'MANUAL'; updatedAt: string }

export type Tracked = {
  code: string
  /** What one unit is worth in the main currency. Null when no stored pair leads there. */
  rate: number | null
  mode: 'AUTO' | 'MANUAL'
  updatedAt: string | null
  /** False when the rate is worked out through another currency. */
  direct: boolean
}

/** Currencies a rate may be worked out through: the ones an amount can be entered in. */
const PIVOTS = ['HUF', 'USD', 'EUR', 'GBP']

/** Every stored rate by `${from}:${to}`. */
export function rateIndex(rows: Pick<RateRow, 'from' | 'to' | 'rate'>[]): Map<string, number> {
  return new Map(rows.map((r) => [`${r.from}:${r.to}`, r.rate]))
}

/**
 * The stored rate, or one through a single other currency (EUR→USD as EUR→HUF→USD).
 * Null when no path exists: that means "cannot be converted", never 0.
 */
export function findRate(index: ReadonlyMap<string, number>, from: string, to: string): number | null {
  if (from === to) return 1
  const direct = index.get(`${from}:${to}`)
  if (direct !== undefined) return direct
  for (const pivot of PIVOTS) {
    if (pivot === from || pivot === to) continue
    const first = index.get(`${from}:${pivot}`)
    const second = index.get(`${pivot}:${to}`)
    if (first !== undefined && second !== undefined) return first * second
  }
  return null
}

/** Every currency there is a pair for, apart from the main one, A to Z. */
export function trackedCurrencies(rows: RateRow[], anchor: string): Tracked[] {
  const index = rateIndex(rows)
  const codes = [...new Set(rows.flatMap((r) => [r.from, r.to]))].filter((code) => code !== anchor).sort()
  return codes.map((code) => {
    const own = rows.find((r) => r.from === code && r.to === anchor)
    // Worked out through another currency: how the first step is set is how this one is.
    const row = own ?? rows.find((r) => r.from === code && index.has(`${r.to}:${anchor}`))
    return {
      code,
      rate: findRate(index, code, anchor),
      mode: row?.mode ?? 'AUTO',
      updatedAt: row?.updatedAt ?? null,
      direct: own !== undefined,
    }
  })
}
