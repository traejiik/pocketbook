import { describe, expect, it } from 'vitest'
import { CATEGORY_COLORS, CATEGORY_PALETTE, freeCategoryColors, luminance, parseHexColor, randomCategoryColor, readableOn } from '@/lib/colors'

describe('category palette', () => {
  it('offers 24 different colours with 24 different names', () => {
    expect(CATEGORY_COLORS).toHaveLength(24)
    expect(new Set(CATEGORY_PALETTE).size).toBe(24)
    expect(new Set(CATEGORY_COLORS.map((c) => c.name)).size).toBe(24)
    for (const hex of CATEGORY_PALETTE) expect(hex).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('keeps the fifteen colours existing categories may already use', () => {
    for (const hex of [
      '#3FBF7F', '#5AA3FF', '#C58CFF', '#FF8A65', '#F5B544', '#6FB8FF', '#7BD3B3', '#E36F8E',
      '#A4D453', '#9C8CFF', '#8E97A8', '#4FB3E0', '#FF6B6B', '#FFD700', '#00CED1',
    ]) expect(CATEGORY_PALETTE).toContain(hex)
  })

  it('leaves out used colours whatever their letter case, and ignores custom ones', () => {
    const free = freeCategoryColors(['#ff6b6b', '#D1365F', '#123456']).map((c) => c.hex)
    expect(free).toHaveLength(22)
    expect(free).not.toContain('#FF6B6B')
    expect(free).not.toContain('#D1365F')
  })

  it('gives an imported category a free colour, and any colour once none is free', () => {
    const last = CATEGORY_PALETTE[7]
    const used = CATEGORY_PALETTE.filter((hex) => hex !== last)
    for (let i = 0; i < 20; i++) expect(randomCategoryColor(used)).toBe(last)
    expect(CATEGORY_PALETTE).toContain(randomCategoryColor(CATEGORY_PALETTE))
  })
})

describe('parseHexColor', () => {
  it('reads six digits with or without the hash', () => {
    expect(parseHexColor('#3fbf7f')).toBe('#3FBF7F')
    expect(parseHexColor(' 3FBF7F ')).toBe('#3FBF7F')
  })

  it('refuses anything else', () => {
    for (const text of ['', '#', '#FFF', '#3FBF7', '#3FBF7FF', '#GGGGGG', 'green']) {
      expect(parseHexColor(text)).toBeNull()
    }
  })
})

describe('text on a category colour', () => {
  it('is the easier of the two to read, and at least 4:1 on all 24', () => {
    for (const hex of CATEGORY_PALETTE) {
      // The app's own near-black and near-white (#1D1D21 and #F6F5F3).
      const dark = (luminance(hex) + 0.05) / (luminance('#1D1D21') + 0.05)
      const light = (luminance('#F6F5F3') + 0.05) / (luminance(hex) + 0.05)
      const chosen = readableOn(hex) === 'dark' ? dark : light
      expect(chosen, hex).toBeGreaterThanOrEqual(Math.min(4.5, Math.max(dark, light)) - 0.01)
      expect(chosen, hex).toBeGreaterThan(4)
    }
    expect(readableOn('#FFD700')).toBe('dark')
    expect(readableOn('#9A4FD6')).toBe('light')
  })
})
