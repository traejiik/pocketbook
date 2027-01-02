import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { placeholderFor } from '@/lib/page-move'

const source = (file: string) => readFileSync(file, 'utf8')
const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => `${dir}/${file}`)

describe('placeholderFor', () => {
  it.each([
    ['/dashboard', '/transactions', 'transactions'],
    ['/dashboard', '/transactions?q=spar', 'transactions'],
    ['/dashboard', '/settings', 'settings'],
    ['/dashboard', '/settings/profile', 'profile'],
    ['/dashboard', '/settings/money', 'settings'],
    ['/settings/money', '/dashboard', 'dashboard'],
  ])('from %s to %s is %s', (from, to, id) => {
    expect(placeholderFor(from, to)).toBe(id)
  })

  it.each([
    ['another month', '/transactions', '/transactions?month=2026-11'],
    ['the same page', '/transactions', '/transactions'],
    ['another section of Settings', '/settings', '/settings/profile'],
    ['a page outside the app', '/dashboard', '/login'],
  ])('is null for %s', (_, from, to) => {
    expect(placeholderFor(from, to)).toBeNull()
  })
})

describe('opening a page', () => {
  it('has no loading.tsx, which would hold every ready page back for 300 ms', () => {
    expect(files('app').filter((file) => /\/loading\.[jt]sx?$/.test(file))).toEqual([])
  })

  it('takes the header’s colours from the page that is shown, never from the hidden one', () => {
    const css = source('app/globals.css')
    const tops = css.split('\n').filter((line) => line.includes(':has([data-top'))
    expect(tops.length).toBeGreaterThan(4)
    for (const top of tops) expect(top).toContain(':not([hidden] *)')
    expect(source('lib/hooks/use-theme-color.ts')).toContain("querySelector('[data-top]:not([hidden] *)')")
    expect(source('components/shell/AppShell.tsx')).toContain('has-[[data-top]:not([hidden]_*)]:pt-0')
  })

  it('goes through the frame from every link and menu outside Settings', () => {
    // These lead nowhere the frame has to know of, or hand the move on to it themselves.
    const own = ['components/shell/PageLink.tsx', 'components/shell/MobileNavList.tsx', 'components/shell/MobileTopBar.tsx', 'components/settings/rows.tsx']
    const links = [...files('components'), ...files('app')]
      .filter((file) => !file.startsWith('app/(app)/settings/') && !own.includes(file))
      .filter((file) => /from ['"]next\/link['"]/.test(source(file)))
    expect(links).toEqual([])
    const pushes = [...files('components'), ...files('app')]
      .filter((file) => file !== 'components/providers/page-move-context.tsx')
      .filter((file) => /router\.push\(\s*[`'"]\/(dashboard|transactions|recurring|savings|categories|insights|settings|\$)/.test(source(file)))
    expect(pushes).toEqual([])
  })

  it('keeps the words in the header’s search until the results land', () => {
    const header = source('components/shell/Header.tsx')
    const enter = header.slice(header.indexOf("e.key === 'Enter'"), header.indexOf("e.key === 'Escape'"))
    expect(enter).toContain('go(`/transactions?q=')
    expect(enter).not.toContain("input.value = ''")
  })

  it('wraps the page, and only the page', () => {
    expect(existsSync('components/shell/PageOrPlaceholder.tsx')).toBe(true)
    expect(source('components/shell/AppShell.tsx')).toMatch(/<PageOrPlaceholder[^]*\{children\}\s*<\/PageOrPlaceholder>\s*<\/main>/)
  })
})
