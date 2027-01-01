import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { countdown } from '@/lib/recurring/countdown'
import { NAV } from '@/components/shell/nav'
import nextConfig from '@/next.config.mjs'

const source = (file: string) => readFileSync(file, 'utf8')

describe('the countdown under Recurring', () => {
  const on = (...days: string[]) => countdown(days, '2026-12-29')

  it.each([
    [['2027-01-01'], 'Upcoming in 3d', 'upcoming in 3 days'],
    [['2026-12-30'], 'Upcoming in 1d', 'upcoming in 1 day'],
    [['2026-12-29'], 'Upcoming today', 'upcoming today'],
    [['2026-12-29', '2026-12-29'], '2 upcoming today', '2 upcoming today'],
    [['2027-01-01', '2027-01-01'], '2 upcoming in 3d', '2 upcoming in 3 days'],
    [['2027-01-01', '2026-12-30', '2026-12-30'], '2 upcoming in 1d', '2 upcoming in 1 day'],
    [['2026-12-20', '2026-12-31'], 'Upcoming in 2d', 'upcoming in 2 days'],
  ])('%j', (days, text, spoken) => {
    expect(on(...days)).toMatchObject({ text, spoken })
  })

  it('says nothing earlier, later or with no rules', () => {
    for (const days of [['2027-01-02'], ['2026-12-28'], []]) expect(on(...days)).toBeNull()
  })

  it('counts calendar days across a clock change', () => {
    expect(countdown(['2027-03-29'], '2027-03-27')).toMatchObject({ days: 2 })
  })
})

describe('Renewals is gone', () => {
  it('its old address leads to Recurring', async () => {
    expect(await nextConfig.redirects!()).toContainEqual({ source: '/renewals', destination: '/recurring', permanent: true })
    expect(existsSync('app/(app)/renewals')).toBe(false)
  })

  it('no menu has it', () => {
    expect(NAV.map((n) => n.id)).toEqual(['dashboard', 'transactions', 'recurring', 'savings', 'categories', 'insights', 'settings'])
  })

  it('the number badge is gone, and every menu reads the one countdown', () => {
    for (const file of ['NavPill', 'Sidebar', 'TabletRail', 'MobileNav', 'AppShell']) {
      expect(source(`components/shell/${file}.tsx`), file).not.toMatch(/RenewalsBadge|upcomingRenewalsCount/)
    }
    for (const file of ['Sidebar', 'TabletRail', 'MobileNav']) {
      expect(source(`components/shell/${file}.tsx`), file).toContain('note.spoken')
    }
    expect(source('components/shell/AppShell.tsx').match(/countdown\(/g)).toHaveLength(1)
  })

  it('nothing in the app still points at the old page', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'app', 'components', 'lib', 'server-actions'], { encoding: 'utf8' })
      .trim().split('\n').filter((f) => /\.tsx?$/.test(f) && existsSync(f))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => /['"`]\/renewals/.test(source(f)))).toEqual([])
  })
})
