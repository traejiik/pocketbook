import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FormError } from '@/components/ui/form-error'
import { transactionMistake } from '@/lib/transactions/mistake'
import { settle } from '@/lib/settle'

const source = (path: string) => readFileSync(path, 'utf8')

describe('a mistake in the transaction sheet', () => {
  const fine = { amount: 12, categoryName: 'Holiday', pot: null, tooLate: null }
  it.each([
    ['no amount', { ...fine, amount: 0 }, 'Enter an amount above zero.'],
    ['an amount it cannot read', { ...fine, amount: NaN }, 'Enter an amount above zero.'],
    ['no category', { ...fine, categoryName: null }, 'Choose a category.'],
    ['a pot with too little', { ...fine, pot: '8000 Ft' }, 'Holiday only holds 8000 Ft.'],
    ['a payment after its due date', { ...fine, tooLate: '20 Jan 2027' }, 'Choose a payment date on or before 20 Jan 2027.'],
    ['nothing wrong', fine, null],
  ])('%s', (_name, input, text) => expect(transactionMistake(input)).toBe(text))

  it('is said once, beside Save, and is never kept', () => {
    const form = source('components/transactions/TransactionForm.tsx')
    expect(form).not.toContain('sonner')
    expect(form).toContain('setProblem(mistake)')
    expect(form.match(/<FormError/g)).toHaveLength(1)
    expect(form.indexOf('<FormError')).toBeGreaterThan(form.indexOf('Footer: stays put'))
  })
})

describe('FormError', () => {
  it('is read out, and takes no room when there is nothing to say', () => {
    expect(renderToStaticMarkup(createElement(FormError, null, 'Choose a category.'))).toMatch(/^<p role="alert"[^>]*>Choose a category\.<\/p>$/)
    expect(renderToStaticMarkup(createElement(FormError, null, null))).toBe('')
  })
})

describe('a write without a connection', () => {
  it('becomes an answer the form can show', async () => {
    expect(await settle(Promise.resolve({ ok: true }))).toEqual({ ok: true })
    expect(await settle(Promise.reject(new TypeError('Failed to fetch')))).toEqual({ failed: true, error: 'Could not reach Pocketbook. Try again.' })
    // The server answered, and what went wrong is in its log.
    expect(await settle(Promise.reject(Object.assign(new Error('x'), { digest: '123' })))).toEqual({ failed: true, error: 'Something went wrong. Try again.' })
  })

  it.each([
    ['components/recurring/RecurringForm.tsx', ['upsertRecurringRule']],
    ['components/categories/CategoryForm.tsx', ['upsertCategory']],
    ['components/categories/AutoFileRules.tsx', ['createCategoryRule', 'deleteCategoryRule']],
    ['components/transactions/ExportTransactions.tsx', ['exportTransactionsCsv']],
    ['components/transactions/TransactionsView.tsx', ['markReviewed']],
  ])('%s keeps the sheet and what was typed', (path, writes) => {
    for (const write of writes) {
      expect(source(path)).toContain(`await settle(${write}(`)
      expect(source(path)).not.toContain(`await ${write}(`)
    }
  })

  it('does not take a rule off the list when it could not be removed', () => {
    expect(source('components/categories/AutoFileRules.tsx')).toMatch(/if \('error' in result\) \{\s*setProblem\(result\.error\)\s*return/)
  })
})
