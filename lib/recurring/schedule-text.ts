// The recurring sheet's two plain-word lines: when a rule charges, and what
// creating it adds to the ledger. Pure, so both update as the form is filled in.

import { fmtDate } from '@/lib/format'
import type { RecurringCatchUpPlan } from './backfill'
import { monthlyOccurrence, parseDateOnly, type Cadence } from './dates'

const UNIT = { WEEKLY: 'week', MONTHLY: 'month', ANNUAL: 'year' } as const
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' })
const shortDay = (iso: string) => fmtDate(iso, { short: true })

export function unitLabel(cycle: Cadence['cycle'], interval: number): string {
  return interval === 1 ? UNIT[cycle] : `${UNIT[cycle]}s`
}

export function ordinal(n: number): string {
  const teens = n % 100 >= 11 && n % 100 <= 13
  return n + (teens ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
}

/** "Every month on the 31st, or the last day of a shorter month". */
export function scheduleText({ cycle, cycleInterval, anchorDay }: Cadence, nextDue: string): string {
  const due = parseDateOnly(nextDue)
  const every = `Every ${cycleInterval === 1 ? '' : `${cycleInterval} `}${unitLabel(cycle, cycleInterval)}`

  if (cycle === 'WEEKLY') {
    return cycleInterval === 1 ? `Every ${weekday.format(due)}` : `${every}, on ${weekday.format(due)}`
  }

  const day = anchorDay ?? due.getUTCDate()
  let text: string
  if (cycle === 'MONTHLY') {
    text = `${every} on the ${ordinal(day)}${day > 28 ? ', or the last day of a shorter month' : ''}`
  } else {
    // 2028 is a leap year, so a 29 February anchor keeps its own day here.
    const longest = monthlyOccurrence(2028, due.getUTCMonth(), day).getUTCDate()
    const leapDay = due.getUTCMonth() === 1 && longest === 29
    text = `${every} on ${longest} ${monthName.format(due)}${leapDay ? ', or the 28th in shorter years' : ''}`
  }

  // The next charge keeps its own date; a different billing day starts after it.
  const onSchedule = monthlyOccurrence(due.getUTCFullYear(), due.getUTCMonth(), day).getTime() === due.getTime()
  return onSchedule ? text : `After that, ${text[0].toLowerCase()}${text.slice(1)}`
}

/** What saving a new rule logs: "Adds 4 charges, 26 Sept to 26 Dec, next due 26 Jan". */
export function catchUpText(
  plan: Pick<RecurringCatchUpPlan, 'transactions' | 'nextDue'>,
  { backfill, installments }: { backfill: boolean; installments: boolean },
): string {
  const { transactions } = plan
  const count = transactions.length
  const next = shortDay(plan.nextDue)
  if (count === 0) return !installments && !backfill ? `Starts with the next one, ${next}` : `Nothing to add, first due ${next}`
  const from = shortDay(transactions[0].date)
  const range = count === 1 ? from : `${from} to ${shortDay(transactions[count - 1].date)}`
  const what = installments ? `the ${count} already paid` : `${count} charge${count === 1 ? '' : 's'}`
  // Held together, so a narrow sheet breaks before it and not inside the date.
  return `Adds ${what}, ${range}, ${`next due ${next}`.replaceAll(' ', '\u00a0')}`
}
