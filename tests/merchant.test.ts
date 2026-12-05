import { describe, expect, it } from 'vitest'
import { normaliseMerchant } from '@/lib/merchant'

// The most valuable table in plan 03: every new bank or wallet format that shows
// up gets a row here before the word lists in lib/merchant.ts change.
const CASES: [raw: string, expected: string][] = [
  // Card and processor prefixes
  ['VISA 1234 LIDL MAGYARORSZAG BP', 'lidl'],
  ['Mastercard xxxx5521 SPAR Budapest', 'spar'],
  ['POS 4410 ALDI 123 BUDAPEST', 'aldi'],
  ['KÁRTYÁS VÁSÁRLÁS TESCO EXTRA 41023', 'tesco extra'],
  ['APPLE PAY Starbucks', 'starbucks'],
  ['Google Pay ROSSMANN 402', 'rossmann'],
  ['VISA **4821 Wizz Air', 'wizz air'],
  // `*` separators
  ['Wolt*Budapest', 'wolt'],
  ['SQ *BLUE BIRD CAFE', 'blue bird cafe'],
  ['PAYPAL *NETFLIX.COM', 'netflix'],
  ['SumUp *Kávézó Pécs', 'kavezo'],
  ['SPOTIFY*P2A9F3C1', 'spotify'],
  // References, domains and company forms
  ['SPOTIFY P2A9F3C1', 'spotify'],
  ['Bolt.eu/o/2311', 'bolt'],
  ['Netflix.com', 'netflix'],
  ['MOL Nyrt. 2210', 'mol'],
  ['Revolut**1234* Lidl', 'lidl'],
  // Accents and spacing
  ['Café   Frei', 'cafe frei'],
  ['Szőlő   Ételbár', 'szolo etelbar'],
  ['  Wolt  ', 'wolt'],
  // Never strip the last word
  ['BP', 'bp'],
  ['7ELEVEN', '7eleven'],
  // Nothing identifying left
  ['VISA 1234', ''],
  ['', ''],
  ['***', ''],
]

describe('normaliseMerchant', () => {
  it.each(CASES)('%j → %j', (raw, expected) => {
    expect(normaliseMerchant(raw)).toBe(expected)
  })

  it('is idempotent', () => {
    for (const [raw] of CASES) {
      const once = normaliseMerchant(raw)
      expect(normaliseMerchant(once)).toBe(once)
    }
  })
})
