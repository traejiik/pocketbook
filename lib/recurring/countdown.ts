/** How many days before a rule is due the menus start counting. */
const DAYS = 3
const DAY_MS = 86_400_000

export interface Countdown {
  days: number
  count: number
  /** Under "Recurring" in the sidebar. */
  text: string
  /** After "Recurring, " in the link's name, where "3d" would be read as letters. */
  spoken: string
}

/**
 * The nearest day, up to 3 days ahead, that a rule is due. Null when there is none.
 * Late rules do not count. Days are `YYYY-MM-DD`.
 */
export function countdown(dueDays: string[], today: string): Countdown | null {
  const ahead = dueDays
    .map((day) => Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS))
    .filter((days) => days >= 0 && days <= DAYS)
  if (ahead.length === 0) return null

  const days = Math.min(...ahead)
  const count = ahead.filter((d) => d === days).length
  const short = days === 0 ? 'today' : `in ${days}d`
  const long = days === 0 ? 'today' : `in ${days} ${days === 1 ? 'day' : 'days'}`
  return {
    days,
    count,
    text: count > 1 ? `${count} upcoming ${short}` : `Upcoming ${short}`,
    spoken: count > 1 ? `${count} upcoming ${long}` : `upcoming ${long}`,
  }
}
