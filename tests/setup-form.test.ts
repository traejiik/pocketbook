import { existsSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/server-actions/setup', () => ({ createOwner: vi.fn(), generateSetupCode: vi.fn(), testSetupCode: vi.fn() }))
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }))

const { SetupForm } = await import('@/app/(auth)/setup/SetupForm')

const render = (initialCodeExpiry: number | null = Date.now() + 60_000) =>
  renderToStaticMarkup(createElement(SetupForm, { initialCodeExpiry }))
const html = render()
const all = (pattern: RegExp, text = html) => [...text.matchAll(pattern)].map((m) => m[0])

describe('the setup page', () => {
  it('has one main area, one heading, and every field once', () => {
    for (const tag of ['main', 'h1', 'form']) expect(all(new RegExp(`<${tag}[ >]`, 'g')), tag).toHaveLength(1)
    expect(html).toContain('id="main-content"')
    for (const name of ['code', 'displayName', 'instanceName', 'email', 'password', 'confirmPassword']) {
      expect(all(new RegExp(`name="${name}"`, 'g')), name).toHaveLength(1)
    }
  })

  it('shows one part on the right page and every part on phones', () => {
    const sections = all(/<section[^>]*>/g)
    expect(sections).toHaveLength(4)
    expect(sections.map((s) => /\bmd:hidden\b/.test(s))).toEqual([false, true, true, true])
    for (const section of sections) expect(section).not.toMatch(/[" ]hidden[" ]/)
  })

  it('names each part', () => {
    for (const title of ['Setup code', 'About you', 'Choose a password', 'Pick a look']) expect(html).toMatch(new RegExp(`<h2[^>]*>${title}</h2>`))
  })

  it('offers a new code only when there is none', () => {
    expect(render(null)).toContain('Get a new code')
    expect(render(null)).toContain('Your setup code has expired.')
    expect(html).not.toContain('Get a new code')
    expect(html).toContain('The code works for 30 minutes.')
  })

  it('turns neither main button off, and shows that something is missing', () => {
    const buttons = all(/<button[^>]*type="submit"[^>]*>/g)
    expect(buttons).toHaveLength(2)
    for (const button of buttons) {
      expect(button).not.toMatch(/ disabled="/)
      expect(button).toContain('aria-disabled="true"')
    }
  })

  it('marks the current tab and turns the ones ahead off', () => {
    const tabs = all(/<button[^>]*>/g, html.slice(html.indexOf('<nav')))
    expect(tabs).toHaveLength(4)
    expect(tabs.map((t) => /aria-current="step"/.test(t))).toEqual([true, false, false, false])
    expect(tabs.map((t) => / disabled="/.test(t))).toEqual([false, true, true, true])
    expect(html).toMatch(/1<span class="sr-only">, Setup code/)
  })

  // The server cannot know the saved one, and a different first render would be a mismatch.
  it('starts on the dark look, whatever is saved', () => {
    const radios = all(/<input[^>]*type="radio"[^>]*>/g)
    expect(radios.map((r) => / checked="/.test(r))).toEqual([true, false])
  })

  it('has lost the grid, the signs and the welcome screen', () => {
    expect(existsSync('app/(auth)/AuthFrame.tsx')).toBe(false)
    expect(html).not.toMatch(/Get started|Self-hosted/)
  })

  it('stops the page turn with reduced motion', () => {
    expect(readFileSync('app/globals.css', 'utf8')).toMatch(/prefers-reduced-motion: no-preference\)[^{]*\{\s*\.setup-page/)
  })
})
