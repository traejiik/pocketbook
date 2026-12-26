import { describe, expect, test } from 'vitest'
import { planRecurringCatchUp } from '@/lib/recurring/backfill'
import { catchUpText, ordinal, scheduleText, unitLabel } from '@/lib/recurring/schedule-text'

const rule = (cycle: 'WEEKLY' | 'MONTHLY' | 'ANNUAL', cycleInterval = 1, anchorDay: number | null = null) =>
  ({ cycle, cycleInterval, anchorDay })

describe('scheduleText', () => {
  test('names the weekday of a weekly rule', () => {
    expect(scheduleText(rule('WEEKLY'), '2026-12-26')).toBe('Every Saturday')
    expect(scheduleText(rule('WEEKLY', 6), '2026-12-26')).toBe('Every 6 weeks, on Saturday')
  })

  test('names the billing day, and what short months do', () => {
    expect(scheduleText(rule('MONTHLY'), '2026-12-26')).toBe('Every month on the 26th')
    expect(scheduleText(rule('MONTHLY', 3), '2026-12-01')).toBe('Every 3 months on the 1st')
    expect(scheduleText(rule('MONTHLY', 1, 31), '2026-12-31')).toBe('Every month on the 31st, or the last day of a shorter month')
    // A 31st rule whose next charge was clamped to 28 February is still on schedule.
    expect(scheduleText(rule('MONTHLY', 1, 31), '2027-02-28')).toBe('Every month on the 31st, or the last day of a shorter month')
  })

  test('a billing day that differs from the next charge starts after it', () => {
    expect(scheduleText(rule('MONTHLY', 1, 15), '2026-12-31')).toBe('After that, every month on the 15th')
  })

  test('names the date of a yearly rule', () => {
    expect(scheduleText(rule('ANNUAL'), '2026-12-26')).toBe('Every year on 26 December')
    expect(scheduleText(rule('ANNUAL', 2), '2026-04-05')).toBe('Every 2 years on 5 April')
    expect(scheduleText(rule('ANNUAL', 1, 29), '2027-02-28')).toBe('Every year on 29 February, or the 28th in shorter years')
  })
})

test('ordinals and units', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal)).toEqual(
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th', '31st'],
  )
  expect(unitLabel('WEEKLY', 1)).toBe('week')
  expect(unitLabel('ANNUAL', 2)).toBe('years')
})

describe('catchUpText', () => {
  const plan = (over: Partial<Parameters<typeof planRecurringCatchUp>[0]> = {}) => planRecurringCatchUp({
    name: 'Rule', amount: 1, currency: 'HUF', cycle: 'MONTHLY', nextDue: '2026-12-26', kind: 'EXPENSE', categoryId: 'c',
    backfillMonths: 4, today: new Date('2026-12-26T12:00:00Z'), ...over,
  })

  test('says what is added and when the next one falls', () => {
    expect(catchUpText(plan(), { backfill: true, installments: false }))
      .toBe('Adds 4 charges, 26 Sept to 26 Dec, next\u00a0due\u00a026\u00a0Jan')
    expect(catchUpText(plan({ backfillMonths: 1 }), { backfill: true, installments: false }))
      .toBe('Adds 1 charge, 26 Dec, next\u00a0due\u00a026\u00a0Jan')
  })

  test('says so when nothing is added', () => {
    expect(catchUpText(plan({ backfill: false }), { backfill: false, installments: false }))
      .toBe('Starts with the next one, 26 Jan')
    expect(catchUpText(plan({ cycle: 'ANNUAL', nextDue: '2027-03-01' }), { backfill: true, installments: false }))
      .toBe('Nothing to add, first due 01 Mar')
  })

  test('an installment plan adds what is already paid', () => {
    expect(catchUpText(plan({ installmentPaid: 3, installmentTotal: 12 }), { backfill: true, installments: true }))
      .toBe('Adds the 3 already paid, 26 Oct to 26 Dec, next\u00a0due\u00a026\u00a0Jan')
  })
})
