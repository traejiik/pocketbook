import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { potLine } from '@/lib/savings/pot-line'
import { groupAmountInput, parseAmountInput } from '@/lib/transactions/amount-input'

const NBSP = '\u00a0'

describe('amount field', () => {
  it.each([
    ['', 0], ['.', 0], [undefined, 0],
    ['6035', 6035], ['6,035', 6035], ['6.035', 6035], ['1.234,50', 1234.5],
    ['42,5', 42.5], ['42.50', 42.5], ['5.', 5], [`50${NBSP}000`, 50000],
  ])('reads %j as %d', (text, value) => {
    expect(parseAmountInput(text)).toBe(value)
  })

  it.each([
    ['', ''], ['.', '.'], ['6035', '6035'], ['50000', `50${NBSP}000`], ['42,5', '42.5'],
    ['42.50', '42.50'], ['42.00', '42.00'], ['1234567,5', `1${NBSP}234${NBSP}567.5`],
  ])('shows %j as %j at rest', (text, shown) => {
    expect(groupAmountInput(text)).toBe(shown)
  })

  it('never changes the value by grouping it', () => {
    for (const text of ['6035', '50000', '6,035', '42,5', '42.50', '1234567.89', '12.3456']) {
      expect(parseAmountInput(groupAmountInput(text))).toBe(parseAmountInput(text))
    }
  })
})

describe('pot line', () => {
  const pot = { pot: 'Emergency fund', available: 412_000 }

  it('shows what a withdrawal leaves', () => {
    expect(potLine({ ...pot, type: 'WITHDRAWAL', requested: 50_000 }))
      .toEqual({ prefix: '', amount: 362_000, text: 'left in Emergency fund', over: false })
  })

  it('shows what a deposit brings it to', () => {
    expect(potLine({ ...pot, type: 'SAVINGS', requested: 50_000 }))
      .toEqual({ prefix: '', amount: 462_000, text: 'in Emergency fund after this', over: false })
  })

  it('shows the balance while there is no amount, or none that converts', () => {
    for (const requested of [0, null]) {
      expect(potLine({ ...pot, type: 'WITHDRAWAL', requested })).toMatchObject({ amount: 412_000, text: 'in Emergency fund', over: false })
    }
  })

  it('flags an overdraw, but lets a rounded balance be emptied', () => {
    expect(potLine({ ...pot, type: 'WITHDRAWAL', requested: 412_001 })).toMatchObject({ prefix: 'Only ', amount: 412_000, over: true })
    expect(potLine({ ...pot, type: 'WITHDRAWAL', requested: 412_000.4 }).over).toBe(false)
    expect(potLine({ ...pot, available: -10, type: 'WITHDRAWAL', requested: 5 })).toMatchObject({ amount: 0, over: true })
  })
})

it('keeps the database out of the browser bundle', () => {
  // The sheet is a client component; money-parse reaches Prisma through lib/fx.
  for (const path of ['lib/transactions/amount-input.ts', 'lib/read-number.ts', 'lib/savings/pot-line.ts']) {
    expect(readFileSync(path, 'utf8')).not.toMatch(/from '@\/lib\/(money-parse|fx|prisma)'/)
  }
})
