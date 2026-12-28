import { describe, expect, it } from 'vitest'
import { UNFOLDED, foldOnScroll, unfoldHere, type FoldState } from '@/lib/nav/fold'

const MAX = 1000
const scroll = (from: FoldState, ...tops: number[]) => tops.reduce((s, top) => foldOnScroll(s, top, MAX), from)

describe('folding the mobile tab bar', () => {
  it('folds once a scroll down passes the distance, however slowly', () => {
    expect(scroll(UNFOLDED, 5, 10, 16).folded).toBe(false)
    expect(scroll(UNFOLDED, 5, 10, 16, 17).folded).toBe(true)
  })

  it('unfolds after the same distance back up', () => {
    const down = scroll(UNFOLDED, 300)
    expect(scroll(down, 284).folded).toBe(true)
    expect(scroll(down, 290, 283).folded).toBe(false)
  })

  it('ignores jitter: each change of direction starts the count again', () => {
    const down = scroll(UNFOLDED, 300)
    expect(scroll(down, 290, 299, 289, 298, 288).folded).toBe(true)
  })

  it('is always open at the top', () => {
    expect(scroll(UNFOLDED, 20, 11).folded).toBe(false)
  })

  it('does not count the bounce past the end of the page', () => {
    const end = scroll(UNFOLDED, MAX)
    expect(scroll(end, MAX + 60, MAX + 5, MAX).folded).toBe(true)
  })

  it('does not fold on the bounce past the top, or on a page too short to scroll', () => {
    expect(scroll(UNFOLDED, -80, -20, 0).folded).toBe(false)
    expect(foldOnScroll(UNFOLDED, 40, 0).folded).toBe(false)
  })

  it('stays open after being opened by hand until the next full scroll down', () => {
    const opened = unfoldHere(scroll(UNFOLDED, 300))
    expect(scroll(opened, 310).folded).toBe(false)
    expect(scroll(opened, 317).folded).toBe(true)
  })
})
