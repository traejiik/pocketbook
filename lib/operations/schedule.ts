import * as z from 'zod'

/** In the order they run. Insights come last, so a check-in counts the charges of its last day, and because they can take half an hour. */
export const JOB_IDS = ['backup', 'fx-sync', 'recurring-sync', 'bell-cleanup', 'monthly-insight'] as const
export type JobId = (typeof JOB_IDS)[number]

export type JobOccurrence = {
  id: string
  scheduledFor: string
}

export type JobState = {
  version: 1
  jobId: JobId
  status: 'running' | 'success' | 'skipped' | 'deferred' | 'failed'
  lastAttempt?: { occurrenceId: string; at: string }
  lastSuccess?: { occurrenceId: string; at: string }
  failureNotifiedFor?: string
  summary?: string
  error?: string
}

export const jobStateSchema: z.ZodType<JobState> = z.object({
  version: z.literal(1),
  jobId: z.enum(JOB_IDS),
  status: z.enum(['running', 'success', 'skipped', 'deferred', 'failed']),
  lastAttempt: z.object({ occurrenceId: z.string(), at: z.string().datetime() }).optional(),
  lastSuccess: z.object({ occurrenceId: z.string(), at: z.string().datetime() }).optional(),
  failureNotifiedFor: z.string().optional(),
  summary: z.string().optional(),
  error: z.string().optional(),
})

const DAILY_SCHEDULES: Record<Exclude<JobId, 'monthly-insight'>, { hour: number; minute: number }> = {
  backup: { hour: 2, minute: 30 },
  'fx-sync': { hour: 3, minute: 0 },
  'recurring-sync': { hour: 3, minute: 10 },
  'bell-cleanup': { hour: 3, minute: 12 },
}

function dateId(date: Date) {
  return date.toISOString().slice(0, 10)
}

/**
 * The morning after every check-in day any setting uses, so the setting never reaches
 * the scheduler: the route skips a morning that is not its own.
 */
const INSIGHT_MORNINGS = [1, 8, 11, 15, 21, 22]
const INSIGHT_TIME = { hour: 3, minute: 15 }

/** Every insight morning of the month `offset` months from `now`'s, oldest first. */
function insightMornings(now: Date, offset: number): Date[] {
  return INSIGHT_MORNINGS.map((day) => new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth() + offset, day, INSIGHT_TIME.hour, INSIGHT_TIME.minute,
  )))
}

function dailyTime(jobId: Exclude<JobId, 'monthly-insight'>, now: Date): Date {
  const { hour, minute } = DAILY_SCHEDULES[jobId]
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute))
}

const DAY_MS = 24 * 60 * 60 * 1000

function occurrenceAt(scheduled: Date): JobOccurrence {
  return { id: dateId(scheduled), scheduledFor: scheduled.toISOString() }
}

export function latestDueOccurrence(jobId: JobId, now: Date): JobOccurrence {
  if (jobId === 'monthly-insight') {
    const mornings = [...insightMornings(now, -1), ...insightMornings(now, 0)]
    return occurrenceAt(mornings.findLast((morning) => morning <= now)!)
  }
  const today = dailyTime(jobId, now)
  return occurrenceAt(today > now ? new Date(today.getTime() - DAY_MS) : today)
}

export function nextOccurrence(jobId: JobId, now: Date): JobOccurrence {
  if (jobId === 'monthly-insight') {
    const mornings = [...insightMornings(now, 0), ...insightMornings(now, 1)]
    return occurrenceAt(mornings.find((morning) => morning > now)!)
  }
  const today = dailyTime(jobId, now)
  return occurrenceAt(today <= now ? new Date(today.getTime() + DAY_MS) : today)
}

export function shouldRunOccurrence(
  state: JobState | null,
  occurrence: JobOccurrence,
  now: Date,
  retryIntervalMs = 15 * 60 * 1000,
): boolean {
  if (state?.lastSuccess?.occurrenceId === occurrence.id) return false
  if (state?.lastAttempt?.occurrenceId !== occurrence.id) return true
  return now.getTime() - new Date(state.lastAttempt.at).getTime() >= retryIntervalMs
}
