import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('@/server-actions/owner-names', () => ({ saveOwnerNames: vi.fn() }))
vi.mock('@/server-actions/settings', () => ({ changePassword: vi.fn(), setShowFullEmail: vi.fn() }))

const { ProfileSettings } = await import('@/app/(app)/settings/ProfileSettings')

const render = (showFullEmail: boolean) =>
  renderToStaticMarkup(createElement(ProfileSettings, { displayName: 'Tida', instanceName: 'Ledger', showFullEmail }))
const emailSwitch = (html: string) => html.match(/<[^>]*role="switch"[^>]*>/)![0]

it('has a switch for the email on the sign-in page', () => {
  expect(render(false)).toContain('Show full email')
  expect(emailSwitch(render(false))).toContain('aria-checked="false"')
  expect(emailSwitch(render(true))).toContain('aria-checked="true"')
})
