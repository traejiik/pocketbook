import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ownerFind = vi.fn()
const settingsFind = vi.fn()
const signIn = vi.fn()
const getProviders = vi.fn()
vi.mock('next-auth/react', () => ({ signIn, getProviders }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'money.local' }) }))
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findFirst: ownerFind }, appSettings: { findUnique: settingsFind } } }))

const { LoginForm } = await import('@/app/(auth)/login/LoginForm')
const { trySignIn } = await import('@/app/(auth)/login/sign-in')
const { default: LoginPage } = await import('@/app/(auth)/login/page')

const render = (props: Partial<ComponentProps<typeof LoginForm>> = {}) =>
  renderToStaticMarkup(createElement(LoginForm, {
    displayName: 'Tida', email: 'm•••@example.com', version: 'v1.2.3', instanceName: 'Ledger', host: 'money.local', passwordChanged: false, ...props,
  }))

describe('the sign-in page', () => {
  it('greets by name, and without one', () => {
    expect(render()).toContain('Welcome back, Tida</h1>')
    expect(render({ displayName: null })).toContain('Welcome back</h1>')
  })

  it('has one password field, one heading and one main area', () => {
    for (const tag of ['input', 'h1', 'main']) expect(render().match(new RegExp(`<${tag}[ >]`, 'g')), tag).toHaveLength(1)
    expect(render()).toContain('id="main-content"')
  })

  it('hides the email on phones only', () => {
    expect(render()).toMatch(/class="[^"]*\bhidden\b[^"]*\bmd:block\b[^"]*">m•••@example\.com</)
  })

  it('says so when the password was just changed', () => {
    expect(render()).not.toContain('Password updated')
    expect(render({ passwordChanged: true })).toMatch(/role="status"[^>]*>Password updated\. Sign in with your new one\./)
  })

  it('names the instance, the address and the version, and leaves out a missing name', () => {
    expect(render()).toMatch(/Ledger<[\s\S]*money\.local<[\s\S]*v1\.2\.3</)
    expect(render({ instanceName: '' })).not.toMatch(/<span[^>]*><\/span>/)
  })

  it('has no spinner, grid or slogan', () => {
    expect(readFileSync('app/(auth)/login/LoginForm.tsx', 'utf8')).not.toMatch(/animate-spin|AuthFrame|Self-hosted/)
  })
})

describe('signing in', () => {
  const failed = 'Could not sign in. Try again.'
  beforeEach(() => {
    signIn.mockReset()
    getProviders.mockReset().mockResolvedValue({ credentials: {} })
  })

  it.each([
    [{ error: undefined }, null],
    [{ error: 'CredentialsSignin' }, 'That password is incorrect.'],
    [{ error: 'Configuration' }, failed],
    [undefined, failed],
  ])('answers %o with %s', async (result, message) => {
    signIn.mockResolvedValue(result)
    expect(await trySignIn('secret')).toBe(message)
  })

  // Auth.js would leave the page for an error page of its own.
  it('does not start when the server is out of reach', async () => {
    getProviders.mockResolvedValue(null)
    expect(await trySignIn('secret')).toBe(failed)
    expect(signIn).not.toHaveBeenCalled()
  })

  it('reports a connection lost halfway', async () => {
    signIn.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await trySignIn('secret')).toBe(failed)
  })
})

describe('the email it is given', () => {
  const props = async () => ((await LoginPage({ searchParams: Promise.resolve({}) })) as ReactElement<ComponentProps<typeof LoginForm>>).props

  beforeEach(() => ownerFind.mockResolvedValue({ displayName: 'Tida', email: 'someone@example.com' }))

  it.each([{ instanceName: null, showFullEmail: false }, null])('is short unless the setting is on', async (settings) => {
    settingsFind.mockResolvedValue(settings)
    expect((await props()).email).toBe('s•••@example.com')
    expect(JSON.stringify(await props())).not.toContain('someone')
  })

  it('is whole when the setting is on', async () => {
    settingsFind.mockResolvedValue({ instanceName: null, showFullEmail: true })
    expect((await props()).email).toBe('someone@example.com')
  })
})
