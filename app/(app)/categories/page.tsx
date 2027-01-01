export const dynamic = 'force-dynamic'

import { getAnchorCurrency } from '@/lib/aggregations'
import { getCategoryRows } from '@/lib/categories/rows'
import { CategoriesView } from './CategoriesView'

export default async function CategoriesPage() {
  const [categories, anchorCurrency] = await Promise.all([getCategoryRows(), getAnchorCurrency()])
  return <CategoriesView anchorCurrency={anchorCurrency} categories={categories} />
}
