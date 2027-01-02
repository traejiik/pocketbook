import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PageTop } from '@/components/shell/PageTop'
import { barOver, settled, showsBehind } from '@/lib/hooks/use-theme-color'

const source = (file: string) => readFileSync(file, 'utf8')

describe('a page with a coloured top', () => {
  it('says its tone, for the header to match', () => {
    const props = { tone: 'orange' as const, children: 'Balance' }
    const html = renderToStaticMarkup(createElement(PageTop, props))
    expect(html).toContain('data-top="orange"')
    expect(html).toContain('page-top')
  })

  it('colours the shell through CSS, for every tone', () => {
    const css = source('app/globals.css')
    for (const tone of ['green', 'orange', 'blue']) expect(css).toContain(`.shell-page:has([data-top='${tone}']:not([hidden] *))`)
    expect(source('components/shell/AppShell.tsx')).toContain('shell-page flex flex-col')
    expect(source('components/shell/AppShell.tsx')).toContain('has-[[data-top]:not([hidden]_*)]:pt-0')
  })

  it('leaves the header and the phone bar no background of their own', () => {
    const header = source('components/shell/Header.tsx')
    const bar = source('components/shell/MobileTopBar.tsx')
    expect(header).toContain('shell-bar')
    expect(bar).toContain('shell-bar-phone')
    expect(header + bar).not.toMatch(/bg-background/)
    expect(header).toContain('[view-transition-name:shell-header]')
    expect(bar).toContain('[view-transition-name:shell-top-bar]')
  })

  it('has a solid bar on phones, since iOS copies its colour into the status bar', () => {
    // With a blur anywhere on the bar, iOS uses the page's background instead.
    const bar = source('components/shell/MobileTopBar.tsx')
    expect(bar).not.toContain('backdrop')
    expect(bar).toContain('sticky top-0')
    expect(source('app/globals.css')).not.toMatch(/\.shell-bar-phone \{[^}]*background\) \/ 0\.9/)
  })

  it('looks again on every page, which brings the phone’s colour back to its first one', () => {
    expect(source('components/shell/AppShell.tsx')).toContain('useThemeColor(pathname)')
  })

  it('falls back to the plain page look once the top has scrolled by', () => {
    const css = source('app/globals.css')
    const past = css.match(/\.shell-bar\[data-past\],\s*\.shell-bar-phone\[data-past\] \{([^}]*)\}/)?.[1]
    for (const name of ['a', 'b', 'ink', 'sub', 'field', 'line']) expect(past).toContain(`--top-${name}: initial`)
  })
})

describe('the bar over a coloured top', () => {
  const top = { top: 72, height: 400 }

  it('starts on the top’s first colour, pulled down or not', () => {
    expect(barOver(top, 72)).toEqual({ mix: 0, past: false })
    expect(barOver({ ...top, top: 130 }, 72)).toEqual({ mix: 0, past: false })
  })

  it('takes the colour the top has right under it', () => {
    expect(barOver({ ...top, top: -28 }, 72)).toEqual({ mix: 25, past: false })
  })

  it('lets go when only the top’s empty end is left', () => {
    expect(barOver({ ...top, top: 72 - 359 }, 72).past).toBe(false)
    expect(barOver({ ...top, top: 72 - 360 }, 72).past).toBe(true)
    expect(barOver({ ...top, top: -2000 }, 72)).toEqual({ mix: 100, past: true })
  })

  it('is the plain bar on a page without a top', () => {
    expect(barOver(null, 72)).toEqual({ mix: 0, past: false })
  })
})

describe('the bounce at either end of the page, on phones', () => {
  it('shows the bar’s colour above the page and the page’s own below it', () => {
    const page = { height: 800, length: 2000 }
    expect(showsBehind({ ...page, y: 0 })).toBe('bar')
    expect(showsBehind({ ...page, y: -60 })).toBe('bar')
    expect(showsBehind({ ...page, y: 600 })).toBe('bar')
    expect(showsBehind({ ...page, y: 1200 })).toBe('page')
    expect(showsBehind({ ...page, y: 1260 })).toBe('page')
    // A page too short to scroll can only be pulled from the top or pushed past the end.
    expect(showsBehind({ height: 800, length: 800, y: 0 })).toBe('bar')
    expect(showsBehind({ height: 800, length: 800, y: 30 })).toBe('page')
  })

  it('keeps what iOS copies in place until the page has come back', () => {
    // iOS does not look while the page is pulled down, so taking the strip away then loses the colour.
    const y = [20, -5, -40, -12, 0, 0, 0]
    const frames: (() => void)[] = []
    const done = vi.fn()
    settled(() => y[0], done, (next) => frames.push(next))
    const doneAt: number[] = []
    while (frames.length && y.length) {
      frames.shift()!()
      if (done.mock.calls.length && !doneAt.length) doneAt.push(y[0])
      y.shift()
    }
    expect(done).toHaveBeenCalledOnce()
    expect(doneAt).toEqual([0])
    expect(y).toHaveLength(1)
  })

  it('a short page still fills the screen, so the colour behind it stays out of sight', () => {
    const shell = source('components/shell/AppShell.tsx').match(/className="([^"]*md:h-dvh[^"]*)"/)![1].split(' ')
    expect(shell).toContain('bg-background')
    expect(shell).toContain('max-md:min-h-dvh')
    // Installed on iOS, `dvh` can leave out the status bar.
    expect(shell).toContain('max-md:[@media(display-mode:standalone)]:min-h-lvh')
  })

  it('sends the colour the bar is going to, not one from halfway through its fade', () => {
    expect(source('app/globals.css')).toMatch(/@property --bar \{[^}]*syntax: '<color>'/)
    expect(source('lib/hooks/use-theme-color.ts')).toContain("getPropertyValue('--bar')")
  })
})
