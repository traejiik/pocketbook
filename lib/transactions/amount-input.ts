// The transaction sheet's amount field: what was typed, read as a number, and
// the grouped form shown once the field loses focus. Pure.

import { readNumber } from '@/lib/read-number'

/** The typed amount, or 0 while there is nothing readable. "6,035" is 6035; "42,5" is 42.5. */
export function parseAmountInput(text: string | undefined): number {
  return readNumber((text ?? '').replace(/[^\d.,]/g, '')) ?? 0
}

/** "50000" → "50 000" (no-break space), decimals as typed. Unreadable text is left alone. */
export function groupAmountInput(text: string): string {
  if (!/\d/.test(text)) return text
  const value = parseAmountInput(text)
  const decimals = Number.isInteger(value) ? /[.,](0{1,2})$/.exec(text)?.[1] : /[.,](\d{1,2})$/.exec(text)?.[1]
  if (!Number.isInteger(value) && !decimals) return text
  return Math.trunc(value).toLocaleString('hu-HU') + (decimals ? `.${decimals}` : '')
}

/** An amount that may be below zero, or null while there is nothing readable. Takes both minus signs. */
export function parseSignedAmount(text: string): number | null {
  if (!/\d/.test(text)) return null
  const value = parseAmountInput(text)
  return /^\s*[-−]/.test(text) && value !== 0 ? -value : value
}

/** A stored amount, as it would be typed. */
export function signedAmountText(value: number): string {
  return (value < 0 ? '−' : '') + groupAmountInput(String(Math.abs(value)))
}
