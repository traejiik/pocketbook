import type { BackupStatus } from '@/lib/operations/backup'

export type BackupHealth = 'Healthy' | 'Failed' | 'Running' | 'Never'

export function backupHealth(status: BackupStatus | null): BackupHealth {
  if (!status) return 'Never'
  if (status.status === 'failed' || status.status === 'invalid') return 'Failed'
  return status.status === 'running' ? 'Running' : 'Healthy'
}

/** When it was last tried, if nothing has succeeded since. */
export function laterAttempt({ attemptedAt, successfulAt }: Pick<BackupStatus, 'attemptedAt' | 'successfulAt'>): string | null {
  return attemptedAt && (!successfulAt || Date.parse(attemptedAt) > Date.parse(successfulAt)) ? attemptedAt : null
}

export function fileSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)}\u00a0GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}\u00a0MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)}\u00a0KB`
  return `${bytes}\u00a0B`
}
