import { describe, expect, it } from 'vitest'
import { savingsReducer, startSelection, type SavingsAction, type SavingsSelection } from '@/lib/savings/selection'

const THIS = '2026-12'
const chart = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)
const reduce = (state: SavingsSelection, action: SavingsAction) => savingsReducer(chart)(state, action)
const start = startSelection(THIS)

describe('what is chosen on Savings', () => {
  it('starts on the total, this month, with its row open', () => {
    expect(start).toEqual({ pot: null, month: THIS, open: [THIS] })
  })
  it('a month in the chart opens only that row', () => {
    expect(reduce({ ...start, open: [THIS, '2026-11'] }, { type: 'month', month: '2026-06' })).toEqual({ pot: null, month: '2026-06', open: ['2026-06'] })
  })
  it('opening a row moves the chart and keeps other rows open', () => {
    expect(reduce(start, { type: 'row', month: '2026-06' })).toEqual({ pot: null, month: '2026-06', open: [THIS, '2026-06'] })
  })
  it('closing a row leaves the chart alone', () => {
    expect(reduce(start, { type: 'row', month: THIS })).toEqual({ pot: null, month: THIS, open: [] })
  })
  it.each(['2024-03', '2027-02'])('a row outside the chart only opens (%s)', (month) => {
    expect(reduce(start, { type: 'row', month })).toEqual({ pot: null, month: THIS, open: [THIS, month] })
  })
  it('a pot goes back to this month, and the same pot again to the total', () => {
    const travel = reduce({ ...start, month: '2026-06', open: ['2026-06'] }, { type: 'pot', pot: 'travel' })
    expect(travel).toEqual({ pot: 'travel', month: THIS, open: [THIS] })
    expect(reduce(travel, { type: 'pot', pot: 'travel' }).pot).toBeNull()
    expect(reduce(travel, { type: 'pot', pot: null }).pot).toBeNull()
  })
})
