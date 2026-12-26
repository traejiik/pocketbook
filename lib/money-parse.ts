// Reading money as iOS Shortcuts sends it (plan 07): the Wallet automation's
// Amount is a locale-formatted string ("3 490 Ft", "€12,50", "$4.99"), often
// with no-break or narrow no-break spaces. Pure; the sign is dropped because
// the transaction's type decides it (AGENTS.md rule 16).

import { isCurrency, type Currency } from '@/lib/fx'
import { foreignCurrencyFor } from '@/lib/foreign-currencies'
import { readNumber } from '@/lib/read-number'

/** `foreign` is a currency Pocketbook does not track but can convert (`convertForeign`). */
export type ParsedMoney =
  | { amount: number; currency: Currency; foreign?: undefined }
  | { amount: number; foreign: string; currency?: undefined }
  | { error: string }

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
  if (stated && !isCurrency(stated) && !foreignCurrencyFor(stated)) return { error: `Unsupported currency ${stated}` }

  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input === 0) return { error: 'Unreadable amount' }
    if (!stated) return { error: 'Missing currency' }
    return money(round2(Math.abs(input)), codeFor(stated)!)
  }

  const text = input.replace(SPACES, ' ').trim()
  const number = NUMBER.exec(text)
  if (!number) return { error: 'Unreadable amount' }

  const label = (text.slice(0, number.index) + ' ' + text.slice(number.index + number[0].length))
    .replace(MINUS, '')
    .trim()
    .toUpperCase()
  let currency: string | null
  if (label) {
    currency = codeFor(label)
    if (!currency) return { error: `Unsupported currency ${label}` }
    if (stated && codeFor(stated) !== currency) return { error: 'Currency mismatch' }
  } else if (stated) {
    currency = codeFor(stated)
  } else {
    return { error: 'Missing currency' }
  }

  const amount = readNumber(number[0].replace(/ /g, ''))
  if (amount === null || amount === 0) return { error: 'Unreadable amount' }
  return money(round2(amount), currency!)
}

function codeFor(label: string): string | null {
  return SYMBOLS[label] ?? foreignCurrencyFor(label)
}

function money(amount: number, code: string): ParsedMoney {
  return isCurrency(code) ? { amount, currency: code } : { amount, foreign: code }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}
