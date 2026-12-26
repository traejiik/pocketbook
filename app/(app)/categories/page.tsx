export const dynamic = 'force-dynamic'

import { getCategoriesWithStats, getAnchorCurrency } from '@/lib/aggregations'
import { prisma } from '@/lib/prisma'
import type { AutoFileRule } from '@/components/categories/AutoFileRules'
import { CategoriesView } from './CategoriesView'

export default async function CategoriesPage() {
  const [categories, anchorCurrency, rules] = await Promise.all([
    getCategoriesWithStats(),
    getAnchorCurrency(),
    prisma.categoryRule.findMany({
      orderBy: [{ hitCount: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, pattern: true, match: true, hitCount: true, lastMatchedAt: true, categoryId: true },
    }),
  ])
  const rulesByCategory = new Map<string, AutoFileRule[]>()
  for (const { categoryId, lastMatchedAt, ...rule } of rules) {
    const list = rulesByCategory.get(categoryId) ?? []
    list.push({ ...rule, lastMatchedAt: lastMatchedAt?.toISOString() ?? null })
    rulesByCategory.set(categoryId, list)
  }

  return (
    <CategoriesView
      anchorCurrency={anchorCurrency}
      categories={categories.map((c: (typeof categories)[number]) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        kind: c.kind as 'INCOME' | 'EXPENSE' | 'SAVINGS',
        includeInBalance: c.includeInBalance,
        includeInSavings: c.includeInSavings,
        txCount: c.txCount,
        txTotalHUF: c.txTotalHUF,
        rules: rulesByCategory.get(c.id) ?? [],
      }))}
    />
  )
}
