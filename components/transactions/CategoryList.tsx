'use client'

import { fmtAnchor } from '@/lib/format'
import { cn } from '@/lib/utils'

/** What the month's expenses went on, whatever else is filtered. Choosing one filters the ledger. */
export function CategoryList({ categories, chosen, onChoose, anchor, className }: {
  categories: { id: string; name: string; color: string; value: number }[]
  /** A category id, or null for all. */
  chosen: string | null
  onChoose: (id: string | null) => void
  anchor: string
  className?: string
}) {
  const all = { id: null, name: 'All categories', color: 'hsl(var(--foreground))', value: categories.reduce((sum, c) => sum + c.value, 0) }
  return (
    <section aria-label="Filter by category" className={cn('calm-card p-2', className)}>
      <h2 className="px-3.5 pt-2.5 pb-2 text-[14px] font-semibold leading-5">Spending by category</h2>
      {[all, ...categories].map((c) => (
        <button
          key={c.id ?? 'all'}
          type="button"
          aria-pressed={chosen === c.id}
          onClick={() => onChoose(c.id)}
          className={cn(
            'flex h-[46px] w-full items-center gap-2.5 rounded-[18px] px-3.5 text-left text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
            chosen === c.id ? 'bg-secondary' : 'hover:bg-secondary/60',
          )}
        >
          <i className="size-2 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
          <span className="min-w-0 truncate">{c.name}</span>
          <span className="tabular ml-auto shrink-0 font-normal text-muted-foreground">{fmtAnchor(c.value, anchor)}</span>
        </button>
      ))}
    </section>
  )
}
