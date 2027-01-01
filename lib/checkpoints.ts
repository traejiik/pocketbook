import { shiftMonthKey } from '@/lib/format'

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
