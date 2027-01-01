import { describe, expect, it } from 'vitest'

import { checkInDays, lastDayOf, NOTES_PER_MONTH } from '@/lib/checkpoints'
import {
  JOB_IDS,
  latestDueOccurrence,
  nextOccurrence,
  shouldRunOccurrence,
  type JobState,
} from '@/lib/operations/schedule'

describe('UTC job occurrences', () => {
  it('uses yesterday before a daily schedule and today after it', () => {
    expect(latestDueOccurrence('backup', new Date('2026-08-19T02:29:59Z'))).toEqual({
      id: '2026-08-18',
      scheduledFor: '2026-08-18T02:30:00.000Z',
    })
    expect(latestDueOccurrence('backup', new Date('2026-08-19T02:30:00Z'))).toEqual({
      id: '2026-08-19',
      scheduledFor: '2026-08-19T02:30:00.000Z',
    })
  })

  it.each([
    ['2027-01-11T03:14:59Z', '2027-01-08'],
    ['2027-01-11T03:15:00Z', '2027-01-11'],
    ['2027-01-20T12:00:00Z', '2027-01-15'],
    ['2027-02-01T03:00:00Z', '2027-01-22'],
  ])('at %s the latest insight morning is %s', (now, id) => {
    expect(latestDueOccurrence('monthly-insight', new Date(now))).toEqual({ id, scheduledFor: `${id}T03:15:00.000Z` })
  })

  it('has a morning after every check-in day of every setting', () => {
    const mornings = new Set<string>()
    for (let day = 1; day <= 31; day++) {
      mornings.add(latestDueOccurrence('monthly-insight', new Date(Date.UTC(2027, 0, day, 12))).id)
    }
    for (const perMonth of NOTES_PER_MONTH) {
      for (const day of [lastDayOf('2026-12'), ...checkInDays('2027-01', perMonth)]) {
        const after = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)
        if (after < '2027-02') expect(mornings).toContain(after)
      }
    }
  })

  it('writes insights after the recurring charges are in', () => {
    expect(JOB_IDS.indexOf('monthly-insight')).toBeGreaterThan(JOB_IDS.indexOf('recurring-sync'))
  })

  it('calculates the next fixed UTC occurrence for settings', () => {
    expect(nextOccurrence('backup', new Date('2026-08-19T02:29:59Z')).scheduledFor)
      .toBe('2026-08-19T02:30:00.000Z')
    expect(nextOccurrence('backup', new Date('2026-08-19T02:30:00Z')).scheduledFor)
      .toBe('2026-08-20T02:30:00.000Z')
    expect(nextOccurrence('monthly-insight', new Date('2026-08-19T12:00:00Z')).scheduledFor)
      .toBe('2026-08-21T03:15:00.000Z')
    expect(nextOccurrence('monthly-insight', new Date('2026-08-22T03:15:00Z')).scheduledFor)
      .toBe('2026-09-01T03:15:00.000Z')
  })
})

describe('job retry gate', () => {
  const occurrence = { id: '2026-08-19', scheduledFor: '2026-08-19T03:00:00.000Z' }

  it('runs missing work and does not repeat a successful occurrence', () => {
    expect(shouldRunOccurrence(null, occurrence, new Date('2026-08-19T03:00:00Z'))).toBe(true)
    expect(shouldRunOccurrence({
      version: 1,
      jobId: 'fx-sync',
      status: 'success',
      lastSuccess: { occurrenceId: occurrence.id, at: '2026-08-19T03:00:10.000Z' },
    }, occurrence, new Date('2026-08-19T12:00:00Z'))).toBe(false)
  })

  it('waits fifteen minutes between retries for the same failed occurrence', () => {
    const state: JobState = {
      version: 1,
      jobId: 'fx-sync',
      status: 'failed',
      lastAttempt: { occurrenceId: occurrence.id, at: '2026-08-19T03:01:00.000Z' },
      error: 'network unavailable',
    }

    expect(shouldRunOccurrence(state, occurrence, new Date('2026-08-19T03:15:59Z'))).toBe(false)
    expect(shouldRunOccurrence(state, occurrence, new Date('2026-08-19T03:16:00Z'))).toBe(true)
  })
})
