import type { NotesPerMonth } from '@/lib/checkpoints'
import type { NotificationEventKey } from '@/lib/notifications/types'
import type { BackupStatus } from '@/lib/operations/backup'

/** One line about a section. `at` is when it happened, drawn after the text; `time` adds the hour. */
export type SummaryLine = { text: string; at?: string; time?: boolean }

export function moneyLine({ anchor, fxAutoSync, lastSync }: { anchor: string; fxAutoSync: boolean; lastSync: string | null }): SummaryLine {
  if (!fxAutoSync) return { text: `${anchor} • rate updates off` }
  return lastSync ? { text: `${anchor} • rates updated`, at: lastSync } : { text: anchor }
}

export const insightsLine = (perMonth: NotesPerMonth): SummaryLine => ({
  text: perMonth === 0 ? 'No check-ins' : `${perMonth} ${perMonth === 1 ? 'check-in' : 'check-ins'} a month`,
})

export function notificationsLine({ enabled, events }: { enabled: boolean; events: Record<NotificationEventKey, boolean> }): SummaryLine {
  if (!enabled) return { text: 'Off' }
  const all = Object.values(events)
  return { text: `Discord • ${all.filter(Boolean).length} of ${all.length} messages` }
}

export function devicesLine(names: string[]): SummaryLine {
  if (names.length === 0) return { text: 'No devices connected' }
  return { text: names.length === 1 ? names[0] : `${names[0]} and ${names.length - 1} more` }
}

export function dataLine(status: BackupStatus | null): SummaryLine {
  if (status?.status === 'failed' || status?.status === 'invalid') return { text: 'Last backup failed' }
  if (status?.successfulAt) return { text: 'Backed up', at: status.successfulAt, time: true }
  return { text: status?.status === 'running' ? 'Backing up now' : 'No backup yet' }
}
