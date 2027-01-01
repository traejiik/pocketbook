import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageTop } from '@/components/shell/PageTop'
import { barOver } from '@/lib/hooks/use-theme-color'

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
    for (const tone of ['green', 'orange', 'blue']) expect(css).toContain(`.shell-page:has([data-top='${tone}'])`)
    expect(source('components/shell/AppShell.tsx')).toContain('shell-page flex flex-col')
    expect(source('components/shell/AppShell.tsx')).toContain('has-[[data-top]]:pt-0')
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
