import type { AutoFileRule } from '@/components/categories/AutoFileRules'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { getCategoriesWithStats } from '@/lib/aggregations'
import { prisma } from '@/lib/prisma'

/** Every category with all that its sheet needs. Categories and Savings both open that sheet. */
export async function getCategoryRows(): Promise<CategoryRow[]> {
  const [categories, rules, recurring] = await Promise.all([
    getCategoriesWithStats(),
    prisma.categoryRule.findMany({
      orderBy: [{ hitCount: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, pattern: true, match: true, hitCount: true, lastMatchedAt: true, categoryId: true },
    }),
    prisma.recurringRule.groupBy({ by: ['categoryId'], _count: { _all: true } }),
  ])
  const rulesByCategory = new Map<string, AutoFileRule[]>()
  for (const { categoryId, lastMatchedAt, ...rule } of rules) {
    const list = rulesByCategory.get(categoryId) ?? []
    list.push({ ...rule, lastMatchedAt: lastMatchedAt?.toISOString() ?? null })
    rulesByCategory.set(categoryId, list)
  }
  const recurringByCategory = new Map(recurring.map((r) => [r.categoryId, r._count._all]))

  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    kind: c.kind,
    includeInBalance: c.includeInBalance,
    includeInSavings: c.includeInSavings,
    txCount: c.txCount,
    txTotalHUF: c.txTotalHUF,
    ruleCount: recurringByCategory.get(c.id) ?? 0,
    rules: rulesByCategory.get(c.id) ?? [],
  }))
}
