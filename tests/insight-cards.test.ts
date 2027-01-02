import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { CheckInTiles } from '@/components/insights/CheckInTiles'
import { NoteCards, type ShownNote } from '@/components/insights/NoteCards'
import type { InsightFacts } from '@/lib/insights/facts'
import { afterPress } from '@/lib/insights/view'

const facts: InsightFacts = {
  v: 1,
  anchor: 'HUF',
  headline: { id: 'g', name: 'Groceries', value: 72_100, prevValue: 33_900, largest: { description: 'Spar weekly shop', amount: 16_200 } },
  quiet: null,
  also: null,
  action: { kind: 'watch', categoryId: 'g', category: 'Groceries', value: 72_100, prevValue: 33_900 },
}
const colors = { g: '#FF8A65' }
const saved: ShownNote = { coversTo: '2026-12-20', facts, texts: ['First text.', 'Second text.', 'Third text.'], writing: false }

function cards(note: Partial<ShownNote> = {}, feedback: 'helpful' | 'not-useful' | null = null, known: Record<string, string> = colors) {
  return renderToStaticMarkup(createElement(NoteCards, { note: { ...saved, ...note }, colors: known, feedback, onFeedback: () => {} })).replaceAll('\u00a0', ' ')
}
const count = (html: string, part: string) => html.split(part).length - 1

describe('the cards', () => {
  it('say what moved, what was behind it, and what to do, in that order', () => {
    const headings = [...cards().matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => m[1])
    expect(headings).toEqual(['Biggest Mover', 'Largest transaction in Groceries', 'Recommended Actions'])
    const quiet = cards({ facts: {
      ...facts, headline: null,
      quiet: { expense: 400_000, prevExpense: 410_000, biggest: { id: 'r', name: 'Rent', value: 210_000 } },
      action: { kind: 'no-change', categoryId: 'r', category: 'Rent', value: 210_000 },
    } })
    expect(quiet).toContain('>Nothing moved much</h3>')
    expect(quiet).toContain('Change nothing')
  })

  it('read the two bars as one label', () => {
    expect(cards()).toContain('role="img" aria-label="Groceries, 1–20 Nov 33 900 Ft, 1–20 Dec 72 100 Ft"')
  })

  it('take a neutral colour for a category that is gone', () => {
    expect(cards()).toContain('#FF8A65')
    const gone = cards({}, null, {})
    expect(gone).not.toContain('#FF8A65')
    expect(gone).toContain('hsl(var(--neutral))')
  })

  it('show a note without facts as text, and one that does not split as well', () => {
    for (const html of [cards({ facts: null }), cards({ texts: ['All of it.'] })]) {
      expect(html).not.toContain('<h3')
      expect(html).toContain('Was this useful?')
    }
  })
})

describe('feedback', () => {
  it('shows what was said, and takes it back when pressed again', () => {
    expect(cards()).toContain('Was this useful?')
    expect(count(cards(), 'aria-pressed="false"')).toBe(2)
    const said = cards({}, 'helpful')
    expect(said).toContain('Feedback saved')
    expect(said).toMatch(/aria-label="Helpful"[^>]*aria-pressed="true"/)
    expect(afterPress('helpful', 'helpful')).toBeNull()
    expect(afterPress('helpful', 'not-useful')).toBe('not-useful')
    expect(afterPress(null, 'helpful')).toBe('helpful')
  })
})

describe('a note being written', () => {
  it('fills its cards from left to right', () => {
    const html = cards({ writing: true, texts: ['First text.', 'Second so'] })
    expect(html).toContain('First text.')
    expect(html).toContain('Second so')
    expect(count(html, 'data-slot="waiting"')).toBe(1)
    expect(html).toContain('aria-busy="true"')
    expect(count(html, 'aria-pressed')).toBe(0)
  })
  it('shows lines until the first word of a card', () => {
    expect(count(cards({ writing: true, texts: [] }), 'data-slot="waiting"')).toBe(3)
    expect(count(cards({ writing: true, texts: ['First text.', ''] }), 'data-slot="waiting"')).toBe(2)
  })
  it('does the same for plain text', () => {
    expect(count(cards({ writing: true, facts: null, texts: [] }), 'data-slot="waiting"')).toBe(1)
    const html = cards({ writing: true, facts: null, texts: ['Early days'] })
    expect(html).toContain('Early days')
    expect(html).not.toContain('waiting')
  })
})

describe('the tiles', () => {
  const tiles = (next: string | null, known: Record<string, string> = colors) => renderToStaticMarkup(createElement(CheckInTiles, {
    month: 'December',
    notes: [{ coversTo: '2026-12-10', facts: null }, { coversTo: '2026-12-20', facts }],
    chosen: '2026-12-20', next, colors: known, onPick: vi.fn(),
  })).replaceAll('\u00a0', ' ')

  it('mark the chosen check-in and name each one in full', () => {
    const html = tiles(null)
    expect(html).toContain('aria-label="Check-ins in December"')
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*aria-label="Check-in on 20 December, Groceries \+38 200 Ft"/)
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*aria-label="Check-in on 10 December, note"/)
    expect(html).not.toContain('>Next<')
  })
  it('say when the next one comes, which cannot be pressed', () => {
    const html = tiles('2026-12-31')
    expect(html).toContain('>31 Dec<')
    expect(html).toContain('>31 December<')
    expect(html).toContain('>Next<')
    expect(count(html, '<button')).toBe(2)
  })
  it('stand newest first where they wrap, with the one to come last', () => {
    const places = [...tiles('2026-12-31').matchAll(/<li[^>]*max-wide:order-\(--place\)[^>]*--place:(\d)/g)].map((m) => Number(m[1]))
    expect(places).toEqual([2, 1, 3])
  })
  it('keep the letters of a category that is gone', () => {
    expect(tiles(null, {})).toContain('>G<')
  })
})
