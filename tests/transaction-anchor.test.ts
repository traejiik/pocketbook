import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { anchorValue } from '@/lib/transactions/anchor'

const rates = { HUF: 1, USD: 360, EUR: 390, GBP: 460 }

describe('anchorValue signs the ledger value from the transaction type', () => {
  it('counts a positively stored expense as money out', () => {
    // The shape a CSV import used to leave behind: EXPENSE with a positive amount.
    expect(anchorValue({ amount: 8900, amountAnchor: 8900, currency: 'HUF', type: 'EXPENSE' }, rates)).toBe(-8900)
  })

  it('treats savings as money out and income as money in', () => {
    expect(anchorValue({ amount: -20000, amountAnchor: -20000, currency: 'HUF', type: 'SAVINGS' }, rates)).toBe(-20000)
    expect(anchorValue({ amount: -1500, amountAnchor: -1500, currency: 'HUF', type: 'INCOME' }, rates)).toBe(1500)
  })

  it('prefers the frozen anchor value and falls back to the live rate for optimistic rows', () => {
    expect(anchorValue({ amount: -10, amountAnchor: -3800, currency: 'EUR', type: 'EXPENSE' }, rates)).toBe(-3800)
    expect(anchorValue({ amount: -10, currency: 'EUR', type: 'EXPENSE' }, rates)).toBe(-3900)
  })

  it('nets a month with a wrongly signed expense the same as a correctly signed one', () => {
    const month = [
      { amount: 500000, amountAnchor: 500000, currency: 'HUF', type: 'INCOME' as const },
      { amount: 120000, amountAnchor: 120000, currency: 'HUF', type: 'EXPENSE' as const },
    ]
    expect(month.reduce((sum, t) => sum + (anchorValue(t, rates) ?? 0), 0)).toBe(380000)
  })
})

describe('a missing rate is never guessed', () => {
  it('gives null for a row with neither a frozen value nor a rate', () => {
    expect(anchorValue({ amount: -10, amountAnchor: null, currency: 'USD', type: 'EXPENSE' }, { HUF: 1 })).toBeNull()
    expect(anchorValue({ amount: -10, currency: 'USD', type: 'EXPENSE' }, { HUF: 1 })).toBeNull()
  })

  it('still values the main currency, and a row whose value was frozen', () => {
    expect(anchorValue({ amount: -10, currency: 'HUF', type: 'EXPENSE' }, { HUF: 1 })).toBe(-10)
    expect(anchorValue({ amount: -10, amountAnchor: -3600, currency: 'USD', type: 'EXPENSE' }, { HUF: 1 })).toBe(-3600)
  })

  it.each(['app/(app)/layout.tsx', 'app/(app)/transactions/page.tsx'])('keeps no fallback rate in %s', (file) => {
    const source = readFileSync(path.resolve(__dirname, '..', file), 'utf8')
    expect(source).not.toMatch(/358\.4|396\.1|452/)
    expect(source).toContain('getAnchorRates')
  })
})
