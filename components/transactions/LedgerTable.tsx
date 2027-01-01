import { ChevronRight } from 'lucide-react'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { ConvertedDot } from '@/components/transactions/ConvertedDot'
import { dayLabel, isSaving, RowAmount, RowCategory, RowName, type LedgerProps } from '@/components/transactions/LedgerRow'
import { convertedText, rowLabelFor } from '@/components/transactions/rows'
import { dayOfWeek } from '@/lib/format'
import { cn } from '@/lib/utils'

const DAY = 'grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 px-6'
const ROW = 'grid grid-cols-[32px_minmax(0,1fr)_124px_124px] items-center gap-3 desk:grid-cols-[minmax(0,1fr)_130px_124px_104px_14px]'

/** The month by day, from tablets up: the day on the left and its rows beside it. */
export function LedgerTable({ groups, value, anchor, onRow, className }: LedgerProps & { className?: string }) {
  return (
    <div className={cn('calm-card overflow-hidden', className)}>
      <div className={cn(DAY, 'h-11 items-center text-[12px] text-muted-foreground')} aria-hidden="true">
        <span>Date</span>
        <div className={ROW}>
          <span className="desk:hidden" />
          <span>Description</span>
          <span>Category</span>
          <span className="text-right">Amount</span>
          <span className="hidden text-right desk:block">In {anchor}</span>
          <span className="hidden desk:block" />
        </div>
      </div>
      {groups.map((g) => (
        <div key={g.date} role="group" aria-label={dayLabel(g.date)} className={cn(DAY, 'border-t border-border')}>
          <div className="flex h-14 items-baseline gap-1.5 pt-3.5 whitespace-nowrap desk:h-12 desk:pt-2.5" aria-hidden="true">
            <b className="tabular text-[24px] font-medium leading-7 tracking-[-0.045em]">{Number(g.date.slice(8))}</b>
            <span className="text-[12.5px] leading-4 text-muted-foreground">{dayOfWeek(g.date)}</span>
          </div>
          <div className="min-w-0 divide-y divide-border/60">
            {g.items.map((tx) => (
              <button
                key={tx.id}
                type="button"
                aria-label={rowLabelFor(tx)}
                onClick={() => onRow(tx)}
                disabled={isSaving(tx)}
                className={cn(
                  ROW,
                  'h-14 w-full text-left decoration-1 underline-offset-[3px] hover:[&_.font-medium.truncate]:underline focus-visible:rounded-[10px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring desk:h-12',
                  isSaving(tx) && 'pointer-events-none opacity-60',
                )}
              >
                <CategoryAvatar name={tx.category.name} color={tx.category.color} size={32} className="desk:hidden" />
                <RowName tx={tx} />
                <RowCategory tx={tx} className="text-[12.5px]" />
                <RowAmount tx={tx} value={value(tx)} anchor={anchor} convertedClassName="desk:hidden" />
                <span className="tabular hidden items-center justify-end gap-1.5 text-[12.5px] whitespace-nowrap text-muted-foreground desk:flex">
                  {tx.original && <ConvertedDot />}
                  {convertedText(value(tx), anchor, '')}
                </span>
                <ChevronRight className="hidden size-3.5 text-muted-foreground desk:block" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
