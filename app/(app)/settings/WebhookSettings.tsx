'use client'

import { useEffect, useState, useTransition } from 'react'

import { CardNote, SettingsButtons, SettingsCard, SettingsField } from '@/components/settings/rows'
import { Button } from '@/components/ui/button'
import { QuestionCard } from '@/components/ui/question-panel'
import {
  evaluateClientNotificationVerification,
  parseFreshNotificationExpiry,
  type TransientNotificationVerification,
} from '@/lib/notifications/client-verification'
import { notificationIdentityKey } from '@/lib/notifications/identity'
import type { AuthenticatedNotificationSettings } from '@/lib/notifications/types'
import { notify } from '@/lib/ui-notify'
import {
  disconnectDiscordNotifications,
  saveNotificationSettings,
  sendTestNotification,
} from '@/server-actions/notifications'

const VERIFICATION_REQUIRED_ERROR = 'Send a successful test for the current webhook, username, and avatar before saving.'

/** Where messages go and who they are from. A change is saved only after that exact pair passed a test. */
export function WebhookSettings({ initialSettings }: { initialSettings: AuthenticatedNotificationSettings }) {
  const initialIdentityKey = notificationIdentityKey({
    webhookUrl: initialSettings.webhookUrl ?? '',
    username: initialSettings.username,
    avatarUrl: initialSettings.avatarUrl,
  })
  const [settings, setSettings] = useState(initialSettings)
  const [webhookUrl, setWebhookUrl] = useState(initialSettings.webhookUrl ?? '')
  const [persistedIdentityKey, setPersistedIdentityKey] = useState<string | null>(
    initialSettings.identityVerified ? initialIdentityKey : null,
  )
  const [transientVerification, setTransientVerification] = useState<TransientNotificationVerification | null>(null)
  const [asking, setAsking] = useState(false)
  const [isPending, startTransition] = useTransition()

  const currentIdentity = {
    webhookUrl,
    username: settings.username,
    avatarUrl: settings.avatarUrl,
  }
  const currentIdentityKey = notificationIdentityKey(currentIdentity)
  const transientMatches = transientVerification?.identityKey === currentIdentityKey
  const canSave = transientMatches && persistedIdentityKey !== currentIdentityKey

  useEffect(() => {
    if (!transientVerification) return
    const remaining = Date.parse(transientVerification.expiresAt) - Date.now()
    const clearIfExpired = () => {
      if (parseFreshNotificationExpiry(transientVerification.expiresAt, Date.now()) === null) {
        setTransientVerification(null)
      }
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') clearIfExpired()
    }
    const timer = window.setTimeout(
      () => setTransientVerification(null),
      Math.max(0, remaining),
    )
    window.addEventListener('focus', clearIfExpired)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', clearIfExpired)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [transientVerification])

  function save() {
    const verification = evaluateClientNotificationVerification(
      persistedIdentityKey,
      transientVerification,
      currentIdentityKey,
      Date.now(),
    )
    if (!verification.canSave) {
      setTransientVerification(null)
      notify.error('Webhook not saved', { detail: VERIFICATION_REQUIRED_ERROR })
      return
    }
    const matchingReceipt = verification.matchingReceipt
    startTransition(async () => {
      try {
        const result = await saveNotificationSettings({
          webhookUrl,
          username: settings.username,
          avatarUrl: settings.avatarUrl,
        }, matchingReceipt)
        if (!result.ok) {
          if (result.error.startsWith('Send a successful test')) {
            setTransientVerification(null)
          }
          notify.error('Webhook not saved', { detail: result.error })
          return
        }
        setSettings(result.settings)
        setWebhookUrl(result.settings.webhookUrl ?? '')
        const returnedIdentityKey = notificationIdentityKey({
          webhookUrl: result.settings.webhookUrl ?? '',
          username: result.settings.username,
          avatarUrl: result.settings.avatarUrl,
        })
        setPersistedIdentityKey(result.settings.identityVerified ? returnedIdentityKey : null)
        setTransientVerification(null)
        notify.success('Webhook saved')
      } catch {
        notify.error('Webhook not saved', { detail: 'Try again.' })
      }
    })
  }

  function disconnect() {
    startTransition(async () => {
      try {
        const result = await disconnectDiscordNotifications()
        setSettings(result.settings)
        setWebhookUrl('')
        setPersistedIdentityKey(null)
        setTransientVerification(null)
        setAsking(false)
        notify.success('Discord disconnected')
      } catch {
        notify.error('Discord not disconnected', { detail: 'Try again.' })
      }
    })
  }

  function sendTest() {
    const testedIdentity = {
      webhookUrl,
      username: settings.username,
      avatarUrl: settings.avatarUrl,
    }
    const testedIdentityKey = notificationIdentityKey(testedIdentity)
    startTransition(async () => {
      try {
        const result = await sendTestNotification(testedIdentity)
        if (!result.ok) {
          setTransientVerification(null)
          notify.error('Test not sent', { detail: result.error })
          return
        }
        const testedVerification = {
          identityKey: testedIdentityKey,
          receipt: result.receipt,
          expiresAt: result.expiresAt,
        }
        if (parseFreshNotificationExpiry(testedVerification.expiresAt, Date.now()) === null) {
          setTransientVerification(null)
          notify.error('Test not sent', { detail: 'Try again.' })
          return
        }
        setTransientVerification(testedVerification)
        notify.success('Test sent')
      } catch {
        setTransientVerification(null)
        notify.error('Test not sent', { detail: 'Try again.' })
      }
    })
  }

  const previewAvatar = settings.avatarUrl
  const saved = persistedIdentityKey === currentIdentityKey

  return (
    <>
      <SettingsCard title="Where it posts" dim={asking}>
        <SettingsField
          id="discord-webhook"
          label="Webhook URL"
          type="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={webhookUrl}
          onChange={(event) => {
            setWebhookUrl(event.target.value)
            setTransientVerification(null)
          }}
          placeholder="https://discord.com/api/webhooks/…"
          hint="Anyone with this URL can post to your channel, so keep it private."
        />
      </SettingsCard>

      <SettingsCard title="Who it’s from" dim={asking}>
        <div className="grid gap-x-4 md:grid-cols-2">
          <SettingsField
            id="discord-username"
            label="Name"
            autoComplete="off"
            maxLength={80}
            value={settings.username}
            onChange={(event) => {
              setSettings((current) => ({ ...current, username: event.target.value }))
              setTransientVerification(null)
            }}
            placeholder="Pocketbook"
          />
          <SettingsField
            id="discord-avatar"
            label="Picture URL (optional)"
            type="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={settings.avatarUrl ?? ''}
            onChange={(event) => {
              setSettings((current) => ({ ...current, avatarUrl: event.target.value || null }))
              setTransientVerification(null)
            }}
            placeholder="https://…"
            hint="Must be a publicly reachable HTTPS image."
          />
        </div>
        <div className="mt-1.5 mb-2 flex items-center gap-3 rounded-2xl bg-foreground/6 px-4 py-3.5">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground/12 bg-cover bg-center text-[17px] font-semibold"
            style={previewAvatar ? { backgroundImage: `url(${JSON.stringify(previewAvatar)})` } : undefined}
          >
            {!previewAvatar && (settings.username.trim().charAt(0) || 'P').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[14.5px] font-semibold leading-5">
              {settings.username || 'Pocketbook'} <span className="ml-0.5 rounded-[5px] bg-foreground/12 px-1.5 py-px text-[11px]">APP</span>
            </div>
            <div className="text-[13px] leading-[18px] text-muted-foreground">Pocketbook notifications connected</div>
          </div>
        </div>
      </SettingsCard>

      {asking ? (
        <QuestionCard
          title="Disconnect Discord?"
          description="Messages stop, and its webhook URL is removed. To connect again, you’ll need to paste the URL."
          confirmLabel="Disconnect"
          pending={isPending}
          returnTo="discord-disconnect"
          orTo="discord-webhook"
          onKeep={() => setAsking(false)}
          onConfirm={disconnect}
        />
      ) : (
        <SettingsCard>
          <CardNote role="status">
            {canSave ? 'Test sent. You can save now.' : saved ? 'Saved and tested.' : 'Send a test first. Save unlocks once it arrives.'}
          </CardNote>
          <SettingsButtons
            left={settings.configured && (
              <Button id="discord-disconnect" variant="secondary" className="text-destructive" disabled={isPending} onClick={() => setAsking(true)}>Disconnect</Button>
            )}
          >
            <Button variant="secondary" disabled={isPending || !webhookUrl.trim() || !settings.username.trim()} onClick={sendTest}>Send test</Button>
            <Button disabled={isPending || !canSave} onClick={save}>Save</Button>
          </SettingsButtons>
        </SettingsCard>
      )}
    </>
  )
}
