import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageTop } from '@/components/shell/PageTop'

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
})
