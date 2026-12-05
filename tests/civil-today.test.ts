import { afterEach, describe, expect, it } from 'vitest'
import { civilTodayUtc } from '@/lib/format'

// Server "today" used to be the UTC day, so between local midnight and the UTC
// rollover a Budapest server still showed last month's KPIs and counted renewal
// days from yesterday. `civilTodayUtc` reads the process timezone's calendar day
// and encodes it the way `@db.Date` stores days: UTC midnight.
describe('civilTodayUtc', () => {
  const originalTz = process.env.TZ
  afterEach(() => {
    process.env.TZ = originalTz
  })

  it('encodes the local calendar day as UTC midnight', () => {
    const d = civilTodayUtc(new Date(2026, 11, 1, 0, 30))
    expect(d.toISOString()).toBe('2026-12-01T00:00:00.000Z')
  })

  it('rolls the month over at Budapest midnight, not at UTC midnight', () => {
    process.env.TZ = 'Europe/Budapest'
    // 23:30 UTC on 30 Nov is 00:30 on 1 Dec in Budapest.
    expect(civilTodayUtc(new Date('2026-11-30T23:30:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z')
    // 22:59 UTC is still 23:59 on 30 Nov there.
    expect(civilTodayUtc(new Date('2026-11-30T22:59:00Z')).toISOString()).toBe('2026-11-30T00:00:00.000Z')
  })

  it('matches the UTC day when the process runs in UTC', () => {
    process.env.TZ = 'UTC'
    expect(civilTodayUtc(new Date('2026-11-30T23:30:00Z')).toISOString()).toBe('2026-11-30T00:00:00.000Z')
  })
})
