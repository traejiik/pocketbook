import { describe, expect, it } from 'vitest'
import { fmtOriginal, fmtOriginalRate, foreignCurrencyFor, originalOf } from '@/lib/foreign-currencies'
import { matchesSearch, paidAmountText, rowLabelFor } from '@/components/transactions/rows'
import type { SerializedTx } from '@/components/transactions/TransactionsView'

describe('foreign currencies', () => {
  it('never claims a tracked, three-decimal or non-national currency', () => {
    for (const code of ['HUF', 'EUR', 'USD', 'GBP', 'KWD', 'BHD', 'JOD', 'OMR', 'TND', 'IQD', 'LYD', 'BTC', 'XAU', 'XDR', '$', '¥', 'KR']) {
      expect(foreignCurrencyFor(code), code).toBeNull()
    }
    expect(foreignCurrencyFor(' ron ')).toBe('RON')
  })

  it('reads the pair off a row, and null off an ordinary one', () => {
    expect(originalOf({ originalAmount: '40.00', originalCurrency: 'RON' })).toEqual({ amount: 40, currency: 'RON' })
    expect(originalOf({ originalAmount: null, originalCurrency: null })).toBeNull()
  })

  it('formats the original and its rate', () => {
    expect(fmtOriginal({ amount: 40, currency: 'RON' })).toBe('40 RON')
    expect(fmtOriginal({ amount: 1234.5, currency: 'PLN' })).toBe('1 234.50 PLN')
    expect(fmtOriginal({ amount: 1250000, currency: 'IDR' })).toBe('1 250 000 IDR')
    expect(fmtOriginalRate(-2740, { amount: 40, currency: 'RON' })).toBe('68.50')
    expect(fmtOriginalRate(2170, { amount: 100000, currency: 'IDR' })).toBe('0.0217')
  })

  it('reaches the row’s accessible name and search', () => {
    const tx: SerializedTx = {
      id: 'a', date: '2026-12-25', description: 'Lunapark', amount: -2740, currency: 'HUF', type: 'EXPENSE',
      original: { amount: 40, currency: 'RON' }, categoryId: 'c', recurringRuleId: null,
      category: { id: 'c', name: 'Fun', color: '#8E97A8', kind: 'EXPENSE' } as SerializedTx['category'],
    }
    expect(rowLabelFor(tx)).toContain(', converted from 40 RON')
    expect(rowLabelFor({ ...tx, original: null })).not.toContain('converted')
    expect(paidAmountText(tx)).toBe('40 RON')
    expect(paidAmountText({ ...tx, original: null })).toBe('2740 Ft')
    expect(paidAmountText({ amount: -4.8, currency: 'EUR' })).toBe('€4.80')
    expect(matchesSearch(tx, 'ron')).toBe(true)
    expect(matchesSearch({ ...tx, original: null }, 'ron')).toBe(false)
  })
})
