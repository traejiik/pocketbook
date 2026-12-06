// Reading money as iOS Shortcuts sends it (plan 07): the Wallet automation's
// Amount is a locale-formatted string ("3 490 Ft", "€12,50", "$4.99"), often
// with no-break or narrow no-break spaces. Pure; the sign is dropped because
// the transaction's type decides it (AGENTS.md rule 16).

import { isCurrency, type Currency } from '@/lib/fx'

export type ParsedMoney = { amount: number; currency: Currency } | { error: string }

const SYMBOLS: Record<string, Currency> = {
  FT: 'HUF',
  HUF: 'HUF',
  '€': 'EUR',
  EUR: 'EUR',
  '£': 'GBP',
  GBP: 'GBP',
  $: 'USD',
  US$: 'USD',
  USD: 'USD',
}

const SPACES = /[    ]/g
const NUMBER = /\d[\d .,]*\d|\d/
const MINUS = /[-−]/g

export function parseMoney(input: string | number, fallbackCurrency?: string): ParsedMoney {
  const stated = fallbackCurrency?.trim().toUpperCase() || undefined
  if (stated && !isCurrency(stated)) return { error: `Unsupported currency ${stated}` }

  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input === 0) return { error: 'Unreadable amount' }
    if (!stated) return { error: 'Missing currency' }
    return { amount: round2(Math.abs(input)), currency: stated as Currency }
  }

  const text = input.replace(SPACES, ' ').trim()
  const number = NUMBER.exec(text)
  if (!number) return { error: 'Unreadable amount' }

  const label = (text.slice(0, number.index) + ' ' + text.slice(number.index + number[0].length))
    .replace(MINUS, '')
    .trim()
    .toUpperCase()
  let currency: Currency | undefined
  if (label) {
    currency = SYMBOLS[label]
    if (!currency) return { error: `Unsupported currency ${label}` }
    if (stated && stated !== currency) return { error: 'Currency mismatch' }
  } else if (stated) {
    currency = stated as Currency
  } else {
    return { error: 'Missing currency' }
  }

  const amount = readNumber(number[0].replace(/ /g, ''))
  if (amount === null || amount === 0) return { error: 'Unreadable amount' }
  return { amount: round2(amount), currency }
}

/**
 * Decide which separator is the decimal one. With both `.` and `,` the last is.
 * With one kind repeated it groups thousands. A single separator followed by
 * exactly three digits groups thousands in every currency (none of HUF, EUR,
 * USD or GBP has three decimal places); anything else is the decimal point.
 */
function readNumber(digits: string): number | null {
  const lastDot = digits.lastIndexOf('.')
  const lastComma = digits.lastIndexOf(',')
  let normalised: string
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ','
    const group = decimal === '.' ? ',' : '.'
    normalised = digits.split(group).join('').replace(decimal, '.')
  } else if (lastDot >= 0 || lastComma >= 0) {
    const separator = lastDot >= 0 ? '.' : ','
    const parts = digits.split(separator)
    const thousands = parts.length > 2 || parts[1].length === 3
    normalised = thousands ? parts.join('') : parts.join('.')
  } else {
    normalised = digits
  }
  const value = Number(normalised)
  return Number.isFinite(value) ? value : null
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}
