import type { CategoryRow } from '@/components/categories/CategoryForm'
import type { CategoryMonth } from '@/lib/aggregations'

export const category = (name: string, kind: CategoryRow['kind'] = 'EXPENSE', over: Partial<CategoryRow> = {}): CategoryRow =>
  ({ id: name, name, kind, color: '#5fb3a1', includeInBalance: true, includeInSavings: true, txCount: 0, txTotalHUF: 0, ruleCount: 0, rules: [], ...over })

/** What one category did in one month. An amount alone is spent on the first ten days. */
export const did = (categoryId: string, month: string, amount: number | [number, number, number], count = 1, missing = 0): CategoryMonth =>
  ({ categoryId, month, parts: typeof amount === 'number' ? [amount, 0, 0] : amount, count, missing })
