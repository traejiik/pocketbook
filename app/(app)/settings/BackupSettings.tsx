'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { ActionRow, CardNote, InfoRow, SettingsCard } from '@/components/settings/rows'
import { When } from '@/components/ui/when'
import type { BackupStatus } from '@/lib/operations/backup'
import { backupHealth, fileSize, laterAttempt } from '@/lib/settings/backup'
import { notify } from '@/lib/ui-notify'
import { runBackupNow } from '@/server-actions/backups'

export function BackupSettings({ status, nextRun, dbSize, dim }: { status: BackupStatus | null; nextRun: string; dbSize: string; dim?: boolean }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const health = pending ? 'Running' : backupHealth(status)
  const attempt = status && laterAttempt(status)

  const backUpNow = () => startTransition(async () => {
    try {
      const result = await runBackupNow()
      if (result.status === 'success') notify.success('Backed up', { detail: 'Checked and safe to restore' })
      else if (result.status === 'already-running') notify.error('Not backed up', { detail: 'A backup is already running.' })
      else notify.error('Not backed up', { detail: 'The reason is under Backups, in Settings.' })
    } catch {
      notify.error('Not backed up', { detail: 'Try again.' })
    }
    router.refresh()
  })

  const last = status?.successfulAt && <When iso={status.successfulAt} />

  return (
    <SettingsCard title="Backups" dim={dim}>
      <ActionRow
        id="back-up"
        label="Last backup"
        sub={{
          Healthy: <>Healthy, {last || 'from an older version'}</>,
          Failed: <><span className="text-destructive">The last try failed.</span> {last ? <>Last good one {last}</> : 'There is none yet'}</>,
          Running: 'Backing up now',
          Never: 'None yet',
        }[health]}
        action="Back up now"
        disabled={pending}
        onPress={backUpNow}
      />
      {health === 'Failed' && status?.error && <CardNote className="text-destructive [overflow-wrap:anywhere]">{status.error}</CardNote>}
      {attempt && <InfoRow label="Last attempt" value={<When iso={attempt} capital />} />}
      <InfoRow label="Next scheduled backup" value={<When iso={nextRun} capital />} />
      {status?.kept !== undefined && <InfoRow label="Kept" value={`${status.kept} backup${status.kept === 1 ? '' : 's'}`} />}
      {status?.filename && <InfoRow label="File" sub={status.filename} value={status.sizeBytes === undefined ? '' : fileSize(status.sizeBytes)} />}
      <InfoRow label="Database size" value={dbSize} />
    </SettingsCard>
  )
}
