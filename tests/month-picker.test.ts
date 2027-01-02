import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { MonthGrid } from '@/components/ui/month-picker'

const grid = (over: Partial<Parameters<typeof MonthGrid>[0]> = {}) =>
  renderToStaticMarkup(h(MonthGrid, { month: '2026-12', last: '2027-01', onPick: vi.fn(), chosen: { current: null }, ...over }))
const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))![0]
const off = (tag: string) => tag.includes('disabled=""')

it('opens on the year of the month shown, and marks that month', () => {
  const html = grid()
  expect(html.match(/<button[^>]*aria-label="[A-Z][a-z]+ 2026"/g)).toHaveLength(12)
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  expect(button(html, 'December 2026')).toContain('aria-pressed="true"')
})

it('offers no month after the last one, nor before the first', () => {
  const now = grid({ month: '2027-01' })
  expect(off(button(now, 'January 2027'))).toBe(false)
  expect(off(button(now, 'February 2027'))).toBe(true)
  expect(off(button(now, 'Next year'))).toBe(true)

  const from = grid({ first: '2026-10' })
  expect(off(button(from, 'September 2026'))).toBe(true)
  expect(off(button(from, 'October 2026'))).toBe(false)
  expect(off(button(from, 'Previous year'))).toBe(true)
  expect(off(button(grid(), 'Previous year'))).toBe(false)
})

it('is the title of both pages that show a month', () => {
  for (const file of ['components/insights/InsightsView.tsx', 'components/transactions/StatementTop.tsx']) {
    expect(readFileSync(file, 'utf8'), file).toMatch(/<h2 [^\n]*aria-live="polite"><MonthPicker /)
  }
})
