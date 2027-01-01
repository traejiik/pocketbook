import { describe, expect, it } from 'vitest'
import { checkInDays, lastCheckIn, nextCheckIn } from '@/lib/checkpoints'
import { periodFor, regenerateDay } from '@/lib/insights/period'

describe('check-in days', () => {
  it.each([[4, ['07', '14', '21', '28']], [3, ['10', '20', '28']], [1, ['28']], [0, []]] as const)('%i a month', (n, days) =>
    expect(checkInDays('2027-02', n)).toEqual(days.map((d) => `2027-02-${d}`)))

  it('the last one over', () => {
    expect(lastCheckIn('2027-01-10', 3)).toBe('2026-12-31')
    expect(lastCheckIn('2027-01-11', 3)).toBe('2027-01-10')
    expect(lastCheckIn('2027-01-15', 1)).toBe('2026-12-31')
    expect(lastCheckIn('2027-01-15', 0)).toBeNull()
  })

  it('the next one due', () => {
    expect(nextCheckIn('2027-01-10', 3, [])).toBe('2027-01-10')
    expect(nextCheckIn('2027-01-10', 3, ['2027-01-10'])).toBe('2027-01-20')
    expect(nextCheckIn('2027-01-31', 3, ['2027-01-31'])).toBeNull()
    expect(nextCheckIn('2027-01-10', 0, [])).toBeNull()
  })
})

describe('what a check-in compares', () => {
  it('part of a month against the same days', () => expect(periodFor('2027-01-10')).toEqual({
    month: '2027-01',
    coversTo: '2027-01-10',
    whole: false,
    cur: { start: '2027-01-01', end: '2027-01-11', short: '1–10 Jan' },
    prev: { start: '2026-12-01', end: '2026-12-11', short: '1–10 Dec' },
    words: 'the first 10 days of January',
    against: 'by 10 December',
    title: '1–10 January 2027',
  }))

  it('a whole month against a whole month', () => expect(periodFor('2027-02-28')).toEqual({
    month: '2027-02',
    coversTo: '2027-02-28',
    whole: true,
    cur: { start: '2027-02-01', end: '2027-03-01', short: 'February' },
    prev: { start: '2027-01-01', end: '2027-02-01', short: 'January' },
    words: 'February',
    against: 'in January',
    title: 'February 2027',
  }))

  it('a shorter month before', () => {
    expect(periodFor('2027-03-30').prev).toEqual({ start: '2027-02-01', end: '2027-03-01', short: '1–28 Feb' })
    expect(periodFor('2027-03-30').against).toBe('by 28 February')
  })

  it('the first day', () => expect(periodFor('2027-01-01')).toMatchObject({
    cur: { short: '1 Jan' }, prev: { short: '1 Dec' }, words: 'the first day of January', title: '1 January 2027',
  }))
})

it('Regenerate writes today, or the whole of a past month', () => {
  expect(regenerateDay('2027-01', '2027-01-15')).toBe('2027-01-15')
  expect(regenerateDay('2026-12', '2027-01-15')).toBe('2026-12-31')
  expect(regenerateDay('2027-02', '2027-01-15')).toBeNull()
  expect(regenerateDay('2026-13', '2027-01-15')).toBeNull()
  expect(regenerateDay('2026-00', '2027-01-15')).toBeNull()
  expect(regenerateDay('nope', '2027-01-15')).toBeNull()
})
