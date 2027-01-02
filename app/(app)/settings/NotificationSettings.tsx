'use client'

import { LinkRow, SettingsCard, SwitchRow } from '@/components/settings/rows'
import { useSaved } from '@/components/settings/use-saved'
import type { NotificationEventKey } from '@/lib/notifications/types'
import { setNotificationSwitch } from '@/server-actions/notifications'

const GROUPS: { title: string; events: { key: NotificationEventKey; label: string; sub: string }[] }[] = [
  {
    title: 'When something goes wrong',
    events: [
      { key: 'systemAlerts', label: 'System alerts', sub: 'Pocketbook stopped or restarted' },
      { key: 'scheduledJobFailures', label: 'Failed jobs', sub: 'A daily job didn’t run' },
      { key: 'backupFailed', label: 'Backup failed', sub: 'With the reason' },
    ],
  },
  {
    title: 'When something is done',
    events: [
      { key: 'recurringActivity', label: 'Recurring logged', sub: 'Rules added to the ledger' },
      { key: 'monthlyInsightReady', label: 'Insight ready', sub: 'A new check-in was written' },
      { key: 'backupCompleted', label: 'Backup done', sub: 'Every night' },
    ],
  },
]

interface NotificationSettingsProps {
  enabled: boolean
  events: Record<NotificationEventKey, boolean>
  username: string
  /** There is a webhook, and it has passed a test. */
  configured: boolean
  tested: boolean
}

export function NotificationSettings({ enabled, events, username, configured, tested }: NotificationSettingsProps) {
  const [on, setOn] = useSaved(enabled, (next) => setNotificationSwitch({ enabled: next }), 'Notifications not changed')
  const ready = configured && tested

  return (
    <>
      <SettingsCard title="Discord">
        <SwitchRow
          id="discord"
          label="Send to Discord"
          sub={ready ? undefined : configured ? 'Send a test first' : 'Connect a webhook first'}
          checked={on}
          // One that is on can always be turned off.
          disabled={!ready && !on}
          onChange={setOn}
        />
        <LinkRow href="/settings/notifications/webhook" label="Webhook and sender" value={configured ? username : 'Not set'} />
      </SettingsCard>
      {GROUPS.map((group) => (
        <SettingsCard key={group.title} title={group.title} dim={!on}>
          {group.events.map(({ key, label, sub }) => <EventRow key={key} eventKey={key} label={label} sub={sub} saved={events[key]} />)}
        </SettingsCard>
      ))}
    </>
  )
}

function EventRow({ eventKey, label, sub, saved }: { eventKey: NotificationEventKey; label: string; sub: string; saved: boolean }) {
  const [on, setOn] = useSaved(saved, (next) => setNotificationSwitch({ event: eventKey, on: next }), 'Notifications not changed')
  return <SwitchRow id={`event-${eventKey}`} label={label} sub={sub} checked={on} onChange={setOn} />
}
