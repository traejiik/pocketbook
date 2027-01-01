'use client'

import { useCallback, useEffect, useState } from 'react'
import { CategoryDrawers } from '@/components/categories/CategoryDrawers'
import { CategoryForm, type CategoryFormTarget, type CategoryRow } from '@/components/categories/CategoryForm'
import { CategoryHighlights } from '@/components/categories/CategoryHighlights'
import { useFabContext } from '@/components/providers/fab-context'
import type { CategoryDrawer, CategoryHighlights as Highlights } from '@/lib/categories/overview'
import type { CategoryKindName } from '@/lib/transactions/type'

/** One drawer is open at a time, or none. */
export function toggled(open: CategoryKindName | null, kind: CategoryKindName): CategoryKindName | null {
  return open === kind ? null : kind
}

export function CategoriesView({ categories, drawers, highlights, anchorCurrency }: {
  categories: CategoryRow[]
  drawers: CategoryDrawer[]
  highlights: Highlights
  anchorCurrency: string
}) {
  const [open, setOpen] = useState<CategoryKindName | null>('EXPENSE')
  // The target stays set after closing, so the sheet slides away with its content.
  const [form, setForm] = useState<CategoryFormTarget | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const openForm = useCallback((kind: CategoryKindName, category: CategoryRow | null = null, deleting = false) => {
    setForm((last) => ({ key: (last?.key ?? 0) + 1, kind, category, deleting }))
    setFormOpen(true)
  }, [])

  // The tab bar's Add.
  const { registerFabAction, clearFabAction } = useFabContext()
  const openNew = useCallback(() => openForm(open ?? 'EXPENSE'), [openForm, open])
  useEffect(() => {
    registerFabAction(openNew)
    return () => clearFabAction()
  }, [registerFabAction, clearFabAction, openNew])

  return (
    <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <CategoryDrawers
        drawers={drawers}
        open={open}
        anchor={anchorCurrency}
        onToggle={(kind) => setOpen((now) => toggled(now, kind))}
        onEdit={(category) => openForm(category.kind, category)}
        onDelete={(category) => openForm(category.kind, category, true)}
        onNew={(kind) => openForm(kind)}
      />
      <CategoryHighlights highlights={highlights} anchor={anchorCurrency} />
      <CategoryForm
        open={formOpen}
        target={form}
        categories={categories}
        anchorCurrency={anchorCurrency}
        onClose={() => setFormOpen(false)}
      />
    </div>
  )
}
