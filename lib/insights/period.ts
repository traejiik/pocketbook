import { lastDayOf } from '@/lib/checkpoints'
import { shiftMonthKey } from '@/lib/format'

/** Days as `YYYY-MM-DD`. `end` is exclusive; `short` is how the bars name it. */
export type Span = { start: string; end: string; short: string }

/** What one note covers, what it is compared with, and how both are said. */
export type InsightPeriod = {
  /** `YYYY-MM`. */
  month: string
  /** The last day covered, which is what identifies a note. */
  coversTo: string
  whole: boolean
  cur: Span
  prev: Span
  /** "January", or "the first 10 days of January". */
  words: string
  /** "in December", or "by 10 December". */
  against: string
  /** "January 2027", or "1–10 January 2027". */
  title: string
}

function named(month: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
}

function dayAfter(day: string): string {
  const next = new Date(`${day}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return next.toISOString().slice(0, 10)
}

/** The 1st to `day`, or the whole month. */
function spanOf(month: string, lastDay: string, whole: boolean): Span {
  const day = Number(lastDay.slice(8))
  const short = named(month, { month: 'short' }).slice(0, 3)
  return {
    start: `${month}-01`,
    end: dayAfter(lastDay),
    short: whole ? named(month, { month: 'long' }) : day === 1 ? `1 ${short}` : `1–${day} ${short}`,
  }
}

/**
 * The same days of the month before, so a note on the 10th never sets ten days
 * against a whole month. The month's last day compares whole months, whatever
 * their lengths; the 29th to 31st stop at a shorter month's end.
 */
export function periodFor(coversTo: string): InsightPeriod {
  const month = coversTo.slice(0, 7)
  const before = shiftMonthKey(month, -1)
  const day = Number(coversTo.slice(8))
  const whole = coversTo === lastDayOf(month)
  const beforeEnd = whole || day > Number(lastDayOf(before).slice(8)) ? lastDayOf(before) : `${before}-${coversTo.slice(8)}`

  const name = named(month, { month: 'long' })
  const beforeName = named(before, { month: 'long' })
  const full = named(month, { month: 'long', year: 'numeric' })
  return {
    month,
    coversTo,
    whole,
    cur: spanOf(month, coversTo, whole),
    prev: spanOf(before, beforeEnd, whole),
    words: whole ? name : day === 1 ? `the first day of ${name}` : `the first ${day} days of ${name}`,
    against: whole ? `in ${beforeName}` : `by ${Number(beforeEnd.slice(8))} ${beforeName}`,
    title: whole ? full : day === 1 ? `1 ${full}` : `1–${day} ${full}`,
  }
}

/** The day Regenerate covers: today, or the whole of a past month. Null for a later month or a bad key. */
export function regenerateDay(month: string, today: string): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) return null
  return month === today.slice(0, 7) ? today : lastDayOf(month)
}
