import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hasUnsavedInput } from '@/lib/forms/unsaved'

type Values = { name: string; amount: string; kind: string; paid?: unknown; rule?: string | null; on?: boolean }
const empty: Values = { name: '', amount: '', kind: 'EXPENSE' }

describe('hasUnsavedInput', () => {
  it('ignores a new entry until something is typed', () => {
    expect(hasUnsavedInput(empty, null, ['name', 'amount'])).toBe(false)
    expect(hasUnsavedInput({ ...empty, kind: 'INCOME' }, null, ['name', 'amount'])).toBe(false)
    expect(hasUnsavedInput({ ...empty, name: '   ' }, null, ['name', 'amount'])).toBe(false)
    expect(hasUnsavedInput({ ...empty, amount: '5' }, null, ['name', 'amount'])).toBe(true)
  })

  it('counts any field of an edit that differs from what is stored', () => {
    const saved: Values = { name: 'Rent', amount: '210000', kind: 'EXPENSE', on: true }
    expect(hasUnsavedInput({ ...saved }, saved, ['name'])).toBe(false)
    expect(hasUnsavedInput({ ...saved, kind: 'INCOME' }, saved, ['name'])).toBe(true)
    expect(hasUnsavedInput({ ...saved, on: false }, saved, ['name'])).toBe(true)
    expect(hasUnsavedInput({ ...saved, name: '' }, saved, ['name'])).toBe(true)
  })

  it('treats an input and its record as equal when they read the same', () => {
    const saved: Values = { name: 'Phone', amount: '12', kind: 'EXPENSE', paid: 3, rule: null }
    expect(hasUnsavedInput({ ...saved, paid: '3', rule: '' }, saved, ['name'])).toBe(false)
    expect(hasUnsavedInput({ ...saved, paid: undefined }, { ...saved, paid: undefined }, ['name'])).toBe(false)
  })
})

describe('sheets that take input', () => {
  const source = (path: string) => readFileSync(path, 'utf8')

  it.each([
    'components/transactions/TransactionForm.tsx',
    'components/recurring/RecurringForm.tsx',
    'components/categories/CategoryForm.tsx',
    'components/import/ImportReviewSheet.tsx',
  ])('%s asks before losing input', (path) => {
    expect(source(path)).toContain('onOpenChange={guard.onOpenChange}')
    expect(source(path)).toContain('{guard.dialog}')
  })
})
