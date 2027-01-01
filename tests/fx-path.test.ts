import { describe, expect, it } from 'vitest'
import { findRate, rateIndex, trackedCurrencies, type RateRow } from '@/lib/fx-path'

const r = (from: string, to: string, rate: number, mode: RateRow['mode'] = 'AUTO'): RateRow =>
  ({ from, to, rate, mode, updatedAt: '2027-01-01T03:00:00.000Z' })
// As they are after switching from HUF to USD.
const rows = [r('USD', 'HUF', 358), r('HUF', 'USD', 0.0028), r('EUR', 'HUF', 396, 'MANUAL'), r('HUF', 'EUR', 0.0025)]

describe('findRate', () => {
  it('takes the stored pair, then a path through one currency, then nothing', () => {
    const index = rateIndex(rows)
    expect(findRate(index, 'EUR', 'HUF')).toBe(396)
    expect(findRate(index, 'EUR', 'USD')).toBeCloseTo(396 * 0.0028)
    expect(findRate(index, 'GBP', 'USD')).toBeNull()
    expect(findRate(index, 'USD', 'USD')).toBe(1)
  })
})

describe('trackedCurrencies', () => {
  it('lists one line per currency, whatever the pairs', () => {
    expect(trackedCurrencies(rows, 'USD').map((t) => [t.code, t.direct, t.mode])).toEqual([
      ['EUR', false, 'MANUAL'], ['HUF', true, 'AUTO'],
    ])
  })
  it('keeps a currency whose rate is missing', () => {
    expect(trackedCurrencies([r('HUF', 'CHF', 0.0024)], 'HUF')).toEqual([
      { code: 'CHF', rate: null, mode: 'AUTO', updatedAt: null, direct: false },
    ])
  })
})
