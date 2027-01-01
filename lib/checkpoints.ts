import { shiftMonthKey } from '@/lib/format'

/** How many notes a month Settings offers. 0 is off. */
export const NOTES_PER_MONTH = [0, 1, 3, 4] as const
export type NotesPerMonth = (typeof NOTES_PER_MONTH)[number]

/** The saved setting. Missing, or a number that is not offered, counts as the default. */
export function notesPerMonthOf(saved: number | undefined): NotesPerMonth {
  return NOTES_PER_MONTH.find((n) => n === saved) ?? 3
}

/** Each setting's days before the month's last one, which is always a check-in day. */
const EARLIER_DAYS: Record<NotesPerMonth, readonly number[]> = { 0: [], 1: [], 3: [10, 20], 4: [7, 14, 21] }

/** The last day of a `YYYY-MM` month, as `YYYY-MM-DD`. */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`
}

/** The days a month's check-ins cover up to. Each note is written the morning after. */
export function checkInDays(month: string, perMonth: NotesPerMonth): string[] {
  if (perMonth === 0) return []
  return [...EARLIER_DAYS[perMonth].map((d) => `${month}-${String(d).padStart(2, '0')}`), lastDayOf(month)]
}

/** The newest check-in day that is over on `today` (`YYYY-MM-DD`). Null when off. */
export function lastCheckIn(today: string, perMonth: NotesPerMonth): string | null {
  const month = today.slice(0, 7)
  const days = [...checkInDays(shiftMonthKey(month, -1), perMonth), ...checkInDays(month, perMonth)]
  return days.filter((d) => d < today).at(-1) ?? null
}

/** The next check-in day in `today`'s month without a note, today included. */
export function nextCheckIn(today: string, perMonth: NotesPerMonth, covered: string[]): string | null {
  return checkInDays(today.slice(0, 7), perMonth).find((d) => d >= today && !covered.includes(d)) ?? null
}

/** A third of a month that is over: the 1st to the 10th, to the 20th, or all of it. */
export type CheckPoint = {
  /** `YYYY-MM`. */
  month: string
  /** How many thirds it covers, from the 1st. */
  parts: 1 | 2 | 3
}

/** The latest check point that is over on `today` (`YYYY-MM-DD`). Until the 10th is over, that is all of last month. */
export function lastCheckPoint(today: string): CheckPoint {
  const month = today.slice(0, 7)
  const day = Number(today.slice(8, 10))
  if (day > 20) return { month, parts: 2 }
  if (day > 10) return { month, parts: 1 }
  return { month: shiftMonthKey(month, -1), parts: 3 }
}
