import { describe, expect, it } from 'vitest'
import { balanceEffect, savingsEffect } from '@/lib/categories/balance-effect'

describe('balanceEffect', () => {
  const back = 'goes back into your balance, in every month'
  const out = 'comes out of your balance, in every month'

  it('says nothing when nothing changes', () => {
    expect(balanceEffect({ kind: 'EXPENSE', total: 500, saved: true, next: true })).toBeNull()
    expect(balanceEffect({ kind: 'EXPENSE', total: 0, saved: true, next: false })).toBeNull()
  })

  it('returns spending to the balance when it is left out, and takes it again', () => {
    expect(balanceEffect({ kind: 'EXPENSE', total: 500, saved: true, next: false })).toEqual({ amount: 500, text: back })
    expect(balanceEffect({ kind: 'EXPENSE', total: 500, saved: false, next: true })).toEqual({ amount: 500, text: out })
  })

  it('works the other way round for income', () => {
    expect(balanceEffect({ kind: 'INCOME', total: 500, saved: true, next: false })).toEqual({ amount: 500, text: out })
    expect(balanceEffect({ kind: 'INCOME', total: 500, saved: false, next: true })).toEqual({ amount: 500, text: back })
  })

  it('treats a pot like spending, and an overdrawn pot like income', () => {
    expect(balanceEffect({ kind: 'SAVINGS', total: 500, saved: true, next: false })).toEqual({ amount: 500, text: back })
    expect(balanceEffect({ kind: 'SAVINGS', total: -500, saved: true, next: false })).toEqual({ amount: 500, text: out })
  })
})

describe('savingsEffect', () => {
  it('takes a pot out of total savings and puts it back', () => {
    expect(savingsEffect({ total: 12000, saved: true, next: false })).toEqual({ amount: 12000, text: 'comes out of total savings, in every month' })
    expect(savingsEffect({ total: 12000, saved: false, next: true })).toEqual({ amount: 12000, text: 'goes back into total savings, in every month' })
  })

  it('raises total savings when an overdrawn pot is left out', () => {
    expect(savingsEffect({ total: -5000, saved: true, next: false })?.text).toContain('goes back into')
  })

  it('is silent when nothing moves', () => {
    expect(savingsEffect({ total: 12000, saved: true, next: true })).toBeNull()
    expect(savingsEffect({ total: 0, saved: true, next: false })).toBeNull()
  })
})
