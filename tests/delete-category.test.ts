import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { DeleteCategory } from '@/components/categories/DeleteCategory'

const source = (path: string) => readFileSync(path, 'utf8')
const row = (name: string, props: Partial<CategoryRow> = {}): CategoryRow => ({
  id: name, name, color: '#FF6B6B', kind: 'EXPENSE', includeInBalance: true, includeInSavings: true,
  txCount: 0, txTotalHUF: 0, ruleCount: 0, rules: [], ...props,
})
const others = [row('Rent'), row('Travel'), row('Salary', { kind: 'INCOME' }), row('Holiday', { kind: 'SAVINGS' })]

function render(props: Partial<CategoryRow>, categories = others) {
  const category = row('Pets', props)
  const html = renderToStaticMarkup(createElement(DeleteCategory, {
    category, categories: [category, ...categories], pending: false, onKeep() {}, onDelete() {},
  }))
  return {
    html,
    text: html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' '),
    chips: [...html.matchAll(/aria-pressed="(true|false)"[^>]*>.*?<\/span>([^<]+)</g)].map((m) => m[2]),
    deleteOff: />Delete<\/button>/.test(html) ? /<button[^>]* disabled=""[^>]*>Delete</.test(html) : null,
  }
}

describe('deleting a category', () => {
  it('an unused one is a plain question', () => {
    const { text, chips, deleteOff } = render({})
    expect(text).toContain('Delete Pets? It has no transactions. This cannot be undone.')
    expect(chips).toEqual([])
    expect(deleteOff).toBe(false)
  })

  it.each([
    [{ txCount: 41 }, 'Where should its 41 transactions go?'],
    [{ txCount: 1, ruleCount: 2 }, 'Where should its 1 transaction and 2 recurring rules go?'],
    [{ ruleCount: 1 }, 'Where should its 1 recurring rule go?'],
  ])('a used one asks where everything goes, and waits for the answer: %o', (used, question) => {
    const { text, deleteOff } = render(used)
    expect(text).toContain(question)
    expect(deleteOff).toBe(true)
  })

  it('offers the other categories of its type, and never itself', () => {
    const { html, chips } = render({ txCount: 3 })
    expect(chips).toEqual(['Rent', 'Travel'])
    expect(html).toMatch(/role="group"[^>]*aria-label="Move them to"|aria-label="Move them to"[^>]*role="group"/)
    expect(render({ txCount: 3, kind: 'SAVINGS' }).chips).toEqual(['Holiday'])
  })

  it('the only one of its type cannot go yet, so there is nothing to confirm', () => {
    const { text, chips, deleteOff } = render({ txCount: 41 }, [row('Salary', { kind: 'INCOME' })])
    expect(text).toContain('It has 41 transactions. Add another expense category to move them to first.')
    expect(chips).toEqual([])
    expect(deleteOff).toBeNull()
  })

  it('says that its auto-file rules go too, when it will really go', () => {
    const rules = [{ id: 'r', pattern: 'vet', match: 'CONTAINS', hitCount: 0, lastMatchedAt: null }] as unknown as CategoryRow['rules']
    expect(render({ rules }).text).toContain('This cannot be undone. Its auto-file rules go too.')
    expect(render({ rules, txCount: 2 }).text).toContain('go? Its auto-file rules go too.')
    expect(render({ txCount: 2 }).text).not.toContain('auto-file')
    expect(render({ rules, txCount: 2 }, []).text).not.toContain('auto-file')
  })

  it('happens in the sheet, and the row’s bin opens it there', () => {
    const [view, form] = [source('app/(app)/categories/CategoriesView.tsx'), source('components/categories/CategoryForm.tsx')]
    expect(view).not.toContain('@/components/ui/dialog')
    expect(view).toContain('onDelete={(category) => openForm(category.kind, category, true)}')
    expect(form).toContain("startWith: target?.deleting ? 'delete' : null")
    // Or the X would have the focus when the sheet opens.
    expect(form).toMatch(/initialFocus=\{target\?\.deleting \? keepRef/)
  })
})
