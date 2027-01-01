import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SearchFrame, TransactionSearch } from '@/components/transactions/TransactionSearch'

const noop = () => {}
const common = {
  query: 'spar',
  onValue: noop,
  monthName: 'October',
  controls: (button: ReactNode) => createElement('div', null, 'Type filters', button),
  children: createElement('div', null, 'The ledger'),
}
const frame = (over: Partial<Parameters<typeof SearchFrame>[0]> = {}) =>
  ({ ...common, mounted: true, shown: true, layer: 'Spar weekly groceries', onOpen: noop, onClose: noop, ...over })

/** The opening tag of a part of the search. */
function part(html: string, name: string): string {
  const at = html.indexOf(`data-part="${name}"`)
  expect(at, name).toBeGreaterThan(-1)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}

/** Every element in a tree, so a button's handler can be read without a browser. */
function elements(node: ReactNode): ReactElement<{ children?: ReactNode; onClick?: () => void }>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  return [node, ...elements(node.props.children)]
}

describe('the open search', () => {
  const html = renderToStaticMarkup(createElement(SearchFrame, frame()))

  it('shows the results over the page', () => {
    expect(html).toContain('Spar weekly groceries')
    expect(part(html, 'layer')).not.toContain('inert')
    expect(part(html, 'layer')).not.toMatch(/ opacity-0/)
  })

  it('takes the toolbar and the page behind it out of the tab order', () => {
    expect(part(html, 'controls')).toContain('inert')
    expect(part(html, 'page')).toContain('inert')
    expect(part(html, 'page')).toContain('blur-[3px]')
  })

  it('labels the field with what it searches', () => {
    expect(html).toContain('aria-label="Search October by description, category or note"')
  })

  it('closes with Cancel, which clears the search', () => {
    const onClose = vi.fn()
    const cancel = elements(SearchFrame(frame({ onClose }))).find((e) => e.props.children === 'Cancel')
    cancel?.props.onClick?.()
    expect(onClose).toHaveBeenCalledOnce()
    const source = readFileSync(path.resolve(__dirname, '../components/transactions/TransactionSearch.tsx'), 'utf8')
    expect(source.slice(source.indexOf('const close ='), source.indexOf('return ('))).toContain("onValue('')")
  })
})

describe('opening the search', () => {
  it('focuses the field within the tap, once it can take focus', () => {
    // A field still marked inert refuses focus, and iOS raises the keyboard only during the tap.
    const source = readFileSync(path.resolve(__dirname, '../components/transactions/TransactionSearch.tsx'), 'utf8')
    const open = source.slice(source.indexOf('const open ='), source.indexOf('const close ='))
    expect(open).not.toContain('requestAnimationFrame')
    expect(open).toMatch(/flushSync\([\s\S]*setShown\(true\)[\s\S]*\}\)\n\s*inputRef\.current\?\.focus\(/)
  })
})

describe('the closed search', () => {
  it('leaves the toolbar and the page reachable, even arriving with a search in the address', () => {
    // A desktop arrives with one from the header, and must not find its page blurred.
    const html = renderToStaticMarkup(createElement(TransactionSearch, { ...common, results: 'Spar weekly groceries', count: 1 }))
    expect(html).not.toContain('inert')
    expect(html).not.toContain('Spar weekly groceries')
    expect(html).toContain('The ledger')
    expect(html).toContain('aria-label="Search transactions"')
  })

  it('is out of reach while it leaves', () => {
    const html = renderToStaticMarkup(createElement(SearchFrame, frame({ shown: false })))
    expect(part(html, 'field')).toContain('inert')
    expect(part(html, 'layer')).toContain('inert')
    expect(part(html, 'page')).not.toContain('inert')
  })
})
