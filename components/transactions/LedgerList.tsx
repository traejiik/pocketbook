import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { dayLabel, isSaving, RowAmount, RowCategory, RowName, type LedgerProps } from '@/components/transactions/LedgerRow'
import { rowLabelFor } from '@/components/transactions/rows'
import { dayOfWeek } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The month by day on phones, and search results: a band for each day, its rows below. */
export function LedgerList({ groups, value, anchor, onRow, className }: LedgerProps & { className?: string }) {
  return (
    <div className={cn('calm-card overflow-hidden', className)}>
      {groups.map((g) => (
        <div key={g.date} role="group" aria-label={dayLabel(g.date)}>
          <div className="tabular flex h-10 items-center justify-between bg-foreground/9 px-4 text-[12px] text-muted-foreground dark:bg-secondary/60" aria-hidden="true">
            <span className="flex items-baseline gap-1.5">
              <b className="text-[20px] font-medium leading-6 tracking-[-0.045em] text-foreground">{Number(g.date.slice(8))}</b>
              <span className="text-[12.5px]">{dayOfWeek(g.date)}</span>
            </span>
            <span>{g.items.length} {g.items.length === 1 ? 'item' : 'items'}</span>
          </div>
          <div className="divide-y divide-border/60">
            {g.items.map((tx) => (
              <button
                key={tx.id}
                type="button"
                aria-label={rowLabelFor(tx)}
                onClick={() => onRow(tx)}
                disabled={isSaving(tx)}
                className={cn(
                  'grid h-[60px] w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-4 text-left transition-colors hover:bg-accent/30 active:bg-accent/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  isSaving(tx) && 'pointer-events-none opacity-60',
                )}
              >
                <CategoryAvatar name={tx.category.name} color={tx.category.color} size={36} />
                <span className="min-w-0">
                  <RowName tx={tx} />
                  <RowCategory tx={tx} className="text-[11.5px] leading-[17px]" />
                </span>
                <RowAmount tx={tx} value={value(tx)} anchor={anchor} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
