export const dynamic = 'force-dynamic'

import { getAnchorCurrency, getCategoryMonths } from '@/lib/aggregations'
import { categoryDrawers, categoryHighlights } from '@/lib/categories/overview'
import { getCategoryRows } from '@/lib/categories/rows'
import { civilTodayUtc } from '@/lib/format'
import { CategoriesView } from './CategoriesView'

export default async function CategoriesPage() {
  const [categories, months, anchorCurrency] = await Promise.all([getCategoryRows(), getCategoryMonths(), getAnchorCurrency()])
  const today = civilTodayUtc().toISOString().slice(0, 10)
  return (
    <CategoriesView
      categories={categories}
      drawers={categoryDrawers(categories, months, today.slice(0, 7))}
      highlights={categoryHighlights(categories, months, today)}
      anchorCurrency={anchorCurrency}
    />
  )
}
