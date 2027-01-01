import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

// Every part drawn open.
vi.mock('@/components/ui/collapsible', () => {
  const open = ({ children }: { children?: ReactNode }) => h('div', null, children)
  return { Collapsible: open, CollapsibleTrigger: open, CollapsibleContent: open }
})

import { ShortcutsGuide } from '@/app/(app)/settings/ShortcutsGuide'

const html = renderToStaticMarkup(h(ShortcutsGuide, { baseUrl: 'https://pocketbook.example' }))
const text = (part: string) => part
  .replace(/<[^>]+>/g, ' ')
  .replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
  .replace(/\s+/g, '')
const count = (pattern: RegExp) => html.match(pattern)?.length ?? 0

// The owner follows these steps word for word in the Shortcuts editor. The look may
// change, the words may not: change the saved copy only together with the steps themselves.
const saved = readFileSync(path.join(__dirname, 'fixtures/shortcuts-guide.txt'), 'utf8').trim().split('\n')

it('keeps every word of the guide, in order', () => {
  const now = text(html)
  let at = 0
  for (const line of saved) {
    const found = now.indexOf(line.replace(/\s+/g, ''), at)
    expect(found, line).toBeGreaterThanOrEqual(at)
    at = found + line.replace(/\s+/g, '').length
  }
})

it('keeps every step, table, field and button', () => {
  expect({ steps: count(/<li/g), tables: count(/<dl/g), fields: count(/<dt/g), variables: count(/text-primary/g), code: count(/<code/g), copy: count(/>Copy</g) })
    .toEqual({ steps: 31, tables: 4, fields: 18, variables: 31, code: 25, copy: 1 })
})
