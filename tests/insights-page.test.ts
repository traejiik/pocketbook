import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/insights' }))
vi.mock('@/server-actions/insights', () => ({ setInsightFeedback: vi.fn() }))

import { InsightsView } from '@/components/insights/InsightsView'
import { Problem } from '@/components/insights/Problem'
import type { InsightFacts } from '@/lib/insights/facts'
import type { InsightNote } from '@/lib/insights/view'
import { savedNote, writingAfter, type Writing } from '@/lib/insights/writing'

const facts: InsightFacts = {
  v: 1,
  anchor: 'HUF',
  headline: { id: 'g', name: 'Groceries', value: 72_100, prevValue: 33_900, largest: { description: 'Spar weekly shop', amount: 16_200 } },
  quiet: null,
  also: null,
  action: { kind: 'watch', categoryId: 'g', category: 'Groceries', value: 72_100, prevValue: 33_900 },
}
const note = (coversTo: string, over: Partial<InsightNote> = {}): InsightNote => ({
  id: coversTo, month: coversTo.slice(0, 7), coversTo, content: `First ${coversTo}.\n\nSecond.\n\nThird.`, facts, feedback: null, ...over,
})
type Props = Parameters<typeof InsightsView>[0]
const render = (over: Partial<Props> = {}) => renderToStaticMarkup(createElement(InsightsView, {
  notes: [note('2026-12-31'), note('2026-12-20')],
  colors: { g: '#FF8A65' },
  firstMonth: '2026-10', latestDataMonth: '2026-12', today: '2027-01-01', perMonth: 3, model: 'llama3.1:8b',
  ...over,
})).replaceAll('\u00a0', ' ').replaceAll('&#x27;', "'")
const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? ''

describe('the page', () => {
  it('opens on the newest check-in, with its text in the HTML', () => {
    const html = render()
    const title = html.match(/<h2[^>]*aria-live.*?<\/h2>/)![0]
    expect(title).toContain('>December 2026</span>')
    // The whole name does not fit beside four buttons on a phone.
    expect(title).toContain('>Dec 2026</span>')
    expect(html).toContain('First 2026-12-31.')
    expect(html).not.toContain('First 2026-12-20.')
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Check-in on 31 December/)
  })

  it('steps from the first month with something in it to this one', () => {
    expect(button(render(), 'Previous month')).not.toContain('disabled=""')
    expect(button(render(), 'Next month')).not.toContain('disabled=""')
    expect(button(render({ firstMonth: '2026-12' }), 'Previous month')).toContain('disabled=""')
    expect(button(render({ today: '2026-12-31' }), 'Next month')).toContain('disabled=""')
  })

  it('links to its settings and names the model in use', () => {
    const html = render()
    expect(html).toMatch(/<a[^>]*aria-label="Insights settings"[^>]*href="\/settings\/insights"|<a[^>]*href="\/settings\/insights"[^>]*aria-label="Insights settings"/)
    expect(html).toContain('llama3.1:8b')
    expect(button(html, 'Regenerate')).not.toBe('')
  })

  it('says when the next check-in comes, in the current month only', () => {
    expect(render()).not.toContain('Next check-in')
    const html = render({ notes: [note('2027-01-10')], today: '2027-01-11' })
    expect(html).toContain('Next check-in')
    expect(html).toContain('20 Jan')
    expect(render({ notes: [note('2027-01-10')], today: '2027-01-11', perMonth: 0 })).not.toContain('Next check-in')
  })

  it('offers to write the first note of a month without any', () => {
    const past = render({ notes: [], latestDataMonth: '2026-12' })
    expect(past).toContain('No notes for December 2026 yet')
    expect(past).toContain('Write a note')
    expect(past).not.toContain('The next one covers')
    expect(button(past, 'Regenerate')).toBe('')

    const current = render({ notes: [], latestDataMonth: '2027-01' })
    expect(current).toContain('No notes for January yet')
    expect(current).toContain('The next one covers up to 10 January.')
    expect(render({ notes: [], latestDataMonth: '2027-01', perMonth: 0 })).not.toContain('The next one covers')
    expect(render({ notes: [], firstMonth: null, latestDataMonth: null })).toContain('No notes for January yet')
  })

  it('shows an old note on its own, without a lone tile', () => {
    const html = render({ notes: [note('2026-12-31', { facts: null })] })
    expect(html).toContain('First 2026-12-31.')
    expect(html).not.toContain('Check-ins in')
  })
})

describe('when a note cannot be written', () => {
  const problem = (kind: 'ollama' | 'unreachable' | 'dropped') =>
    renderToStaticMarkup(createElement(Problem, { kind, onLook: () => {} })).replaceAll('&#x27;', "'")
  it('says what happened to the notes', () => {
    expect(problem('ollama')).toContain("Ollama didn't answer. Your notes are unchanged.")
    expect(problem('ollama')).toContain('href="/settings/insights"')
    expect(problem('unreachable')).toContain("The note couldn't be started. Your notes are unchanged.")
    expect(problem('dropped')).toContain('The connection dropped, but the note is still being written.')
    expect(problem('dropped')).toContain('Look again')
  })
})

describe('writing a note', () => {
  const after = (events: Parameters<typeof writingAfter>[1][]) => events.reduce<Writing | null>(writingAfter, null)
  const start = { start: { coversTo: '2027-01-11', facts } }

  it('puts the words in the card last started', () => {
    expect(after([start])).toEqual({ month: '2027-01', coversTo: '2027-01-11', facts, texts: [] })
    expect(after([start, { card: 0 }, { delta: 'One' }, { delta: ' two' }, { card: 1 }, { delta: 'Three' }])?.texts).toEqual(['One two', 'Three'])
  })
  it('empties a card that is asked for again', () => {
    expect(after([start, { card: 0 }, { delta: 'One' }, { card: 1 }, { delta: ' ' }, { card: 1 }])?.texts).toEqual(['One', ''])
  })
  it('ends with the saved note, which has the repaired text', () => {
    const writing = after([start, { card: 0 }, { delta: '72100 Ft' }])!
    expect(savedNote(writing, { id: 'n', content: '72 100 Ft' })).toEqual({
      id: 'n', month: '2027-01', coversTo: '2027-01-11', content: '72 100 Ft', facts, feedback: null,
    })
  })
})
