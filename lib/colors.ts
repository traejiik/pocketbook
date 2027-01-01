/**
 * Helpers for the data-driven category colours (stored as six-digit hex).
 * These are the one place hex is allowed (category identity), so converting a
 * stored `#RRGGBB` into a translucent tint for avatars/dots lives here.
 */

/** `#RRGGBB` → `rgba(r, g, b, a)`. Falls back to the raw value if not hex. */
export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** How bright a `#RRGGBB` is, 0 to 1, as contrast ratios count it. */
export function luminance(hex: string): number {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** Whether near-black or near-white text reads better on a category's colour. */
export function readableOn(hex: string): 'dark' | 'light' {
  // Where both read equally well: the product of the two texts' own brightness (+ 0.05).
  return (luminance(hex) + 0.05) ** 2 > 0.0595 ? 'dark' : 'light'
}

/**
 * First letter (or digit) of up to `max` words, uppercased: "Emergency Fund" → "EF".
 * Punctuation never counts as an initial — "Food & Groceries" → "FG",
 * "Allowance (Home)" → "AH" — and a word with no letter or digit is skipped.
 * A name with no letters at all (an emoji, say) falls back to its first character.
 */
export function initials(name: string, max = 2): string {
  const letters = name
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0])
    .filter((ch): ch is string => !!ch);
  if (letters.length === 0) return Array.from(name.trim())[0] ?? '';
  return letters.slice(0, max).join('').toUpperCase();
}

/**
 * The swatches the Categories form offers, and the pool a category created from
 * an import picks from, ordered by hue. Category colour is identity, not chrome,
 * so hex is allowed here (AGENTS.md §1). The names are what a screen reader says.
 */
export const CATEGORY_COLORS = [
  { hex: '#FF6B6B', name: 'Coral' },
  { hex: '#D1365F', name: 'Crimson' },
  { hex: '#E36F8E', name: 'Rose' },
  { hex: '#E05BD0', name: 'Magenta' },
  { hex: '#C58CFF', name: 'Lilac' },
  { hex: '#9A4FD6', name: 'Violet' },
  { hex: '#9C8CFF', name: 'Periwinkle' },
  { hex: '#4B6BF5', name: 'Royal blue' },
  { hex: '#5AA3FF', name: 'Blue' },
  { hex: '#6FB8FF', name: 'Sky' },
  { hex: '#4FB3E0', name: 'Cyan' },
  { hex: '#00CED1', name: 'Turquoise' },
  { hex: '#1D9488', name: 'Teal' },
  { hex: '#7BD3B3', name: 'Mint' },
  { hex: '#3FBF7F', name: 'Green' },
  { hex: '#3F9142', name: 'Forest' },
  { hex: '#A4D453', name: 'Lime' },
  { hex: '#A89A2E', name: 'Olive' },
  { hex: '#FFD700', name: 'Yellow' },
  { hex: '#F5B544', name: 'Amber' },
  { hex: '#FF8A65', name: 'Orange' },
  { hex: '#B0703C', name: 'Brown' },
  { hex: '#8E97A8', name: 'Grey' },
  { hex: '#5B7FA6', name: 'Slate' },
] as const

export const CATEGORY_PALETTE: readonly string[] = CATEGORY_COLORS.map((c) => c.hex)

/** What someone typed as a six-digit `#RRGGBB`, or null. A missing `#` is forgiven. */
export function parseHexColor(text: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(text.trim())
  return m ? `#${m[1].toUpperCase()}` : null
}

/** The palette without `used`. Stored colours can be in either letter case. */
export function freeCategoryColors(used: Iterable<string>) {
  const taken = new Set(Array.from(used, (hex) => hex.toUpperCase()))
  return CATEGORY_COLORS.filter((c) => !taken.has(c.hex))
}

/**
 * A palette colour for a category created without the user choosing one: one that
 * is not in `used` while there is any, then any at all.
 */
export function randomCategoryColor(used: Iterable<string> = []): string {
  const free = freeCategoryColors(used)
  const pool = free.length > 0 ? free : CATEGORY_COLORS
  return pool[Math.floor(Math.random() * pool.length)].hex
}
