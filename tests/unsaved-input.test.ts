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

describe('bottom sheets', () => {
  const source = (path: string) => readFileSync(path, 'utf8')

  it.each([
    'components/transactions/TransactionForm.tsx',
    'components/recurring/RecurringForm.tsx',
    'components/categories/CategoryForm.tsx',
    'components/import/ImportReviewSheet.tsx',
  ])('%s asks before losing input, at the bottom of the sheet', (path) => {
    expect(source(path)).toContain('onOpenChange={guard.onOpenChange}')
    expect(source(path)).toContain('<SheetQuestion guard={guard}')
    // The form fades and cannot be changed meanwhile.
    expect(source(path)).toContain('inert={!!guard.asking}')
    // And it gives up its height first, so a phone shows the answers without scrolling.
    expect(source(path)).toContain('inert:shrink-[99] inert:opacity-[.32]')
    expect(source(path)).not.toContain('guard.dialog')
  })

  it.each([
    'components/transactions/TransactionForm.tsx',
    'components/recurring/RecurringForm.tsx',
    'components/categories/CategoryForm.tsx',
  ])('%s does not save from under a question', (path) => {
    // The question is inside the form, so ⌘↵ would reach it.
    expect(source(path)).toMatch(/e\.key === 'Enter'\) \{\s+e\.preventDefault\(\);?\s+if \(guard\.asking\) return/)
  })

  it('the shared sheet draws the grab bar, and only from the bottom', () => {
    const sheet = source('components/ui/sheet.tsx')
    expect(sheet).toContain('const draggable = side === "bottom"')
    expect(sheet).toMatch(/\{draggable && \([\s\S]{0,200}h-1\.5 w-10 rounded-full bg-border/)
    // On the viewport, not the popup: a drag that starts beside the panel counts too
    expect(sheet).toMatch(/Viewport\s+className="fixed inset-0 z-50"\s+data-base-ui-swipe-ignore=\{draggable \? undefined : ""\}/)
  })

  it('keeps the colour picker out of the drag', () => {
    expect(source('components/categories/CategoryForm.tsx')).toMatch(/data-base-ui-swipe-ignore="" className="category-picker/)
  })
})
