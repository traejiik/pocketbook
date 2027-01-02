import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/notifications', () => ({ setNotificationSwitch: vi.fn() }))

import { NotificationSettings } from '@/app/(app)/settings/NotificationSettings'
import { NOTIFICATION_EVENT_KEYS, type NotificationEventKey } from '@/lib/notifications/types'

const source = readFileSync(
  join(process.cwd(), 'app/(app)/settings/WebhookSettings.tsx'),
  'utf8',
)

function textBetween(text: string, start: string, end: string) {
  const startIndex = text.indexOf(start)

  expect(startIndex).toBeGreaterThanOrEqual(0)
  expect(text.indexOf(start, startIndex + start.length)).toBe(-1)

  const endIndex = text.indexOf(end, startIndex + start.length)
  expect(endIndex).toBeGreaterThan(startIndex)
  expect(text.indexOf(end, endIndex + end.length)).toBe(-1)

  return text.slice(startIndex, endIndex)
}

function sourceBetween(start: string, end: string) {
  return textBetween(source, start, end)
}

function expectInOrder(text: string, snippets: string[]) {
  let previousIndex = -1

  for (const snippet of snippets) {
    const index = text.indexOf(snippet)
    expect(index).toBeGreaterThan(previousIndex)
    previousIndex = index
  }
}

describe('notification settings webhook field', () => {
  it('shows the stored webhook in a visible URL field and retains it after save', () => {
    const webhookBlock = sourceBetween('id="discord-webhook"', 'id="discord-username"')

    expect(source).toContain("useState(initialSettings.webhookUrl ?? '')")
    expect(webhookBlock).toContain('type="url"')
    expect(webhookBlock).not.toContain('type="password"')
    expect(webhookBlock).toContain('autoComplete="off"')
    expect(webhookBlock).toContain('autoCapitalize="none"')
    expect(webhookBlock).toContain('spellCheck={false}')
    expect(webhookBlock).toContain('placeholder="https://discord.com/api/webhooks/…"')
    expect(source).toContain("setWebhookUrl(result.settings.webhookUrl ?? '')")
  })

  it('describes the webhook field with its privacy helper', () => {
    const webhookBlock = sourceBetween('id="discord-webhook"', 'id="discord-username"')

    expect(webhookBlock).toContain('hint="Anyone with this URL can post to your channel, so keep it private."')
  })

  it('uses a generic transport error without masking action validation errors', () => {
    expect(source).toContain("notify.error('Webhook not saved', { detail: 'Try again.' })")
    expect(source).not.toContain('Check the webhook and avatar URLs, then try again.')
  })
})

describe('notification settings verification behaviour', () => {
  it('tests the current unsaved identity and gates Save on matching proof', () => {
    const sendTestBlock = sourceBetween('  function sendTest() {', '\n\n  const previewAvatar')
    const failedTestBlock = textBetween(
      sendTestBlock,
      '        if (!result.ok) {',
      '        const testedVerification = {',
    )
    const successfulTestBlock = textBetween(
      sendTestBlock,
      '        const testedVerification = {',
      '      } catch {',
    )
    const caughtTestBlock = textBetween(
      sendTestBlock,
      '      } catch {',
      '    })\n  }',
    )
    const footerBlock = sourceBetween(
      '<SettingsButtons\n',
      '</SettingsButtons>',
    )

    expectInOrder(sendTestBlock, [
      'const testedIdentity = {',
      'const testedIdentityKey = notificationIdentityKey(testedIdentity)',
      'startTransition(async () => {',
      'await sendTestNotification(testedIdentity)',
    ])
    expect(sendTestBlock).toContain('webhookUrl,')
    expect(sendTestBlock).toContain('username: settings.username,')
    expect(sendTestBlock).toContain('avatarUrl: settings.avatarUrl,')
    expectInOrder(failedTestBlock, [
      'setTransientVerification(null)',
      "notify.error('Test not sent', { detail: result.error })",
      'return',
    ])
    expectInOrder(successfulTestBlock, [
      'const testedVerification = {',
      'identityKey: testedIdentityKey,',
      'receipt: result.receipt,',
      'expiresAt: result.expiresAt,',
      'parseFreshNotificationExpiry(testedVerification.expiresAt, Date.now()) === null',
      'setTransientVerification(null)',
      "notify.error('Test not sent', { detail: 'Try again.' })",
      'return',
      'setTransientVerification(testedVerification)',
      "notify.success('Test sent')",
    ])
    expectInOrder(caughtTestBlock, [
      'setTransientVerification(null)',
      "notify.error('Test not sent', { detail: 'Try again.' })",
    ])
    expect(footerBlock).not.toContain('!settings.configured')
    expect(footerBlock).toContain(
      'disabled={isPending || !webhookUrl.trim() || !settings.username.trim()}',
    )
    expect(footerBlock).toContain('disabled={isPending || !canSave}')
  })

  it('trusts only an initially verified persisted identity or an unexpired matching receipt', () => {
    const stateDerivationBlock = sourceBetween(
      '  const initialIdentityKey = notificationIdentityKey({',
      '\n\n  useEffect(() => {',
    )
    const initialIdentityBlock = textBetween(
      stateDerivationBlock,
      '  const initialIdentityKey = notificationIdentityKey({',
      '\n  const [settings, setSettings]',
    )
    const currentIdentityBlock = textBetween(
      stateDerivationBlock,
      '  const currentIdentity = {',
      '\n  const currentIdentityKey =',
    )
    const transientMatchesBlock = textBetween(
      stateDerivationBlock,
      '  const transientMatches =',
      '\n  const canSave =',
    )
    const canSaveBlock = sourceBetween('  const canSave =', '\n\n  useEffect(() => {')

    expectInOrder(stateDerivationBlock, [
      'const initialIdentityKey = notificationIdentityKey({',
      'initialSettings.identityVerified ? initialIdentityKey : null',
      'const currentIdentity = {',
      'const currentIdentityKey = notificationIdentityKey(currentIdentity)',
      'const transientMatches =',
      'const canSave =',
    ])
    expectInOrder(initialIdentityBlock, [
      "webhookUrl: initialSettings.webhookUrl ?? '',",
      'username: initialSettings.username,',
      'avatarUrl: initialSettings.avatarUrl,',
    ])
    expectInOrder(currentIdentityBlock, [
      'webhookUrl,',
      'username: settings.username,',
      'avatarUrl: settings.avatarUrl,',
    ])
    expect(transientMatchesBlock).toContain(
      'transientVerification?.identityKey === currentIdentityKey',
    )
    expect(transientMatchesBlock).not.toContain('Date.now()')
    expect(source).not.toContain('eslint-disable-next-line react-hooks/purity')
    expect(canSaveBlock).toContain(
      'const canSave = transientMatches && persistedIdentityKey !== currentIdentityKey',
    )
  })

  it('drops the proof when any part of the identity changes', () => {
    const webhookBlock = sourceBetween('id="discord-webhook"', 'id="discord-username"')
    const usernameBlock = sourceBetween('id="discord-username"', 'id="discord-avatar"')
    const avatarBlock = sourceBetween('id="discord-avatar"', 'Pocketbook notifications connected')

    expect(webhookBlock).toContain('setTransientVerification(null)')
    expect(usernameBlock).toContain('setTransientVerification(null)')
    expect(avatarBlock).toContain('setTransientVerification(null)')
  })

  it('expires transient proof and forwards only a receipt matching the current identity', () => {
    const effectBlock = sourceBetween('  useEffect(() => {', '\n\n  function save()')
    const saveBlock = sourceBetween('  function save() {', '\n\n  function disconnect()')
    const localSaveGuardBlock = textBetween(
      saveBlock,
      '    const verification = evaluateClientNotificationVerification(',
      '    startTransition(async () => {',
    )

    expectInOrder(effectBlock, [
      'const remaining = Date.parse(transientVerification.expiresAt) - Date.now()',
      'const clearIfExpired = () => {',
      'parseFreshNotificationExpiry(transientVerification.expiresAt, Date.now()) === null',
      'setTransientVerification(null)',
      'const handleVisibilityChange = () => {',
      "document.visibilityState === 'visible'",
      'const timer = window.setTimeout(',
      '() => setTransientVerification(null)',
      'Math.max(0, remaining)',
      "window.addEventListener('focus', clearIfExpired)",
      "document.addEventListener('visibilitychange', handleVisibilityChange)",
      'return () => {',
      'window.clearTimeout(timer)',
      "window.removeEventListener('focus', clearIfExpired)",
      "document.removeEventListener('visibilitychange', handleVisibilityChange)",
      '}, [transientVerification])',
    ])
    expectInOrder(localSaveGuardBlock, [
      'evaluateClientNotificationVerification(',
      'persistedIdentityKey,',
      'transientVerification,',
      'currentIdentityKey,',
      'Date.now()',
      'if (!verification.canSave) {',
      'setTransientVerification(null)',
      "notify.error('Webhook not saved', { detail: VERIFICATION_REQUIRED_ERROR })",
      'return',
      'const matchingReceipt = verification.matchingReceipt',
    ])
    expect(saveBlock).toContain('}, matchingReceipt)')
    expect(source).toContain(
      "const VERIFICATION_REQUIRED_ERROR = 'Send a successful test for the current webhook, username, and avatar before saving.'",
    )
  })

  it('promotes only verified action results and drops rejected verification proof', () => {
    const saveBlock = sourceBetween('  function save() {', '\n\n  function disconnect()')
    const failedSaveBlock = textBetween(
      saveBlock,
      '        if (!result.ok) {',
      '        setSettings(result.settings)',
    )
    const successfulSaveBlock = textBetween(
      saveBlock,
      '        setSettings(result.settings)',
      '      } catch {',
    )

    expectInOrder(failedSaveBlock, [
      "result.error.startsWith('Send a successful test')",
      'setTransientVerification(null)',
      "notify.error('Webhook not saved', { detail: result.error })",
      'return',
    ])
    expectInOrder(successfulSaveBlock, [
      'setSettings(result.settings)',
      "setWebhookUrl(result.settings.webhookUrl ?? '')",
      'const returnedIdentityKey = notificationIdentityKey({',
      "webhookUrl: result.settings.webhookUrl ?? '',",
      'username: result.settings.username,',
      'avatarUrl: result.settings.avatarUrl,',
      'setPersistedIdentityKey(result.settings.identityVerified ? returnedIdentityKey : null)',
      'setTransientVerification(null)',
      "notify.success('Webhook saved')",
    ])
  })

  it('clears persisted and transient client proof after disconnecting', () => {
    const disconnectBlock = sourceBetween('  function disconnect() {', '\n\n  function sendTest()')

    expectInOrder(disconnectBlock, [
      'await disconnectDiscordNotifications()',
      'setSettings(result.settings)',
      "setWebhookUrl('')",
      'setPersistedIdentityKey(null)',
      'setTransientVerification(null)',
      "notify.success('Discord disconnected')",
    ])
  })
})

describe('the Notifications page', () => {
  const events = Object.fromEntries(NOTIFICATION_EVENT_KEYS.map((key) => [key, true])) as Record<NotificationEventKey, boolean>
  const render = (over: Partial<Parameters<typeof NotificationSettings>[0]> = {}) =>
    renderToStaticMarkup(h(NotificationSettings, { enabled: true, events, username: 'Ledger', configured: true, tested: true, ...over }))

  it('lists what it can send, what went wrong first', () => {
    expectInOrder(render(), [
      'Send to Discord', 'Webhook and sender', 'Ledger',
      'When something goes wrong', 'System alerts', 'Failed jobs', 'Backup failed',
      'When something is done', 'Recurring logged', 'Insight ready', 'Backup done',
    ])
  })

  it('has one named switch per message, and one for Discord', () => {
    const html = render()
    expect(html.match(/role="switch"/g)).toHaveLength(7)
    for (const key of NOTIFICATION_EVENT_KEYS) expect(html).toContain(`for="event-${key}"`)
  })

  it('dims the messages while Discord is off', () => {
    expect(render({ enabled: false }).match(/<section inert/g)).toHaveLength(2)
    expect(render()).not.toContain('<section inert')
  })

  it('cannot be turned on without a tested webhook, and says why', () => {
    for (const [over, why] of [
      [{ configured: false, tested: false }, 'Connect a webhook first'],
      [{ tested: false }, 'Send a test first'],
    ] as const) {
      const html = render({ enabled: false, ...over })
      expect(html).toContain(why)
      expect(html).toMatch(/aria-disabled="true"|data-disabled/)
    }
  })
})
