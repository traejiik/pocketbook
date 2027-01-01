import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { When } from '@/components/ui/when'
import { dayAndTime, dayOf } from '@/lib/when'

const now = new Date('2027-01-01T23:30:00Z')

describe('when something happened', () => {
  it.each([
    ['2027-01-01T01:30:00Z', 'Europe/Budapest', 'yesterday, 02:30'], // it is already 2 January there
    ['2027-01-01T01:30:00Z', 'UTC', 'today, 01:30'],
    ['2026-12-31T23:30:00Z', 'UTC', 'yesterday, 23:30'],
    ['2026-12-28T01:30:00Z', 'UTC', '28 Dec, 01:30'],
    ['2026-03-28T00:05:00Z', 'UTC', '28 Mar 2026, 00:05'],
    ['2027-01-02T02:30:00Z', 'UTC', 'tomorrow, 02:30'],
  ])('%s in %s', (iso, zone, text) => expect(dayAndTime(iso, now, zone)).toBe(text))

  it('can leave the time out', () => expect(dayOf('2027-01-01T01:30:00Z', now, 'UTC')).toBe('today'))

  it('is a machine-readable time in the page', () => {
    expect(renderToStaticMarkup(createElement(When, { iso: '2025-06-01T02:30:00.000Z', capital: true })))
      .toBe('<time dateTime="2025-06-01T02:30:00.000Z" class="tabular">1 Jun 2025, 02:30</time>')
  })
})
