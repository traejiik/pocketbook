import { describe, expect, it } from 'vitest'
import { balanceEffect } from '@/lib/categories/balance-effect'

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
