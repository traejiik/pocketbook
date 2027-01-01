'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { ExportPopover } from '@/components/transactions/ExportTransactions'
import { buttonVariants } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import type { TxTypeFilter } from '@/lib/transactions/type'
import { cn } from '@/lib/utils'

const TYPES: { label: string; value: TxTypeFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Income', value: 'INCOME' },
  { label: 'Expenses', value: 'EXPENSE' },
  { label: 'Savings', value: 'SAVINGS' },
]

/** One 52px row. On phones Export is at the end of the ledger instead. */
export function LedgerToolbar({ type, onType, month, searchButton }: {
  type: TxTypeFilter
  onType: (type: TxTypeFilter) => void
  /** The month on the page, `YYYY-MM`. */
  month: string
  searchButton: ReactNode
}) {
  return (
    <div className="flex h-[52px] items-center gap-2">
      <Segmented size="xl" options={TYPES} value={type} onChange={onType} className="max-desk:flex max-desk:min-w-0 max-desk:flex-1 max-desk:[&>button]:flex-1" />
      <span className="contents md:max-desk:*:-order-1">{searchButton}</span>
      <ExportPopover month={month} className="ml-auto max-md:hidden" />
    </div>
  )
}

/**
 * The filters whose own control does not show at this width: the category list needs a
 * wide window and the header search a desktop one. Without these, a window made narrower
 * would keep filtering with nothing to say so.
 */
export function FilterChips({ category, onClearCategory, query, onClearQuery }: {
  category: string | null
  onClearCategory: () => void
  query: string
  onClearQuery: () => void
}) {
  const q = query.trim()
  if (!category && !q) return null
  return (
    <div className={cn('mb-3 flex flex-wrap gap-2', category ? 'wide:hidden' : 'desk:hidden')}>
      {category && <Chip label={category} onClick={onClearCategory} className="wide:hidden" />}
      {q && <Chip label={`“${q}”`} onClick={onClearQuery} className="desk:hidden" />}
    </div>
  )
}

function Chip({ label, onClick, className }: { label: string; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      aria-label={`Remove filter: ${label}`}
      onClick={onClick}
      className={cn(buttonVariants({ variant: 'surface' }), 'max-w-full', className)}
    >
      <span className="truncate">{label}</span>
      <X aria-hidden="true" />
    </button>
  )
}
