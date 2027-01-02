'use client'

import { Plus } from 'lucide-react'
import { DASHBOARD_ROW, DashboardEmpty, DashboardSection } from '@/components/dashboard/DashboardSection'
import { useTransactionSheet } from '@/components/providers/sheet-context'
import { Button } from '@/components/ui/button'
import { monthName, spendingRows, type DashboardMonth } from '@/lib/dashboard/months'
import { fmtAnchor } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The chosen month's biggest categories. Each ring is a share of that month's expenses. */
export function SpendingBreakdown({ month, past, previous, anchor, className }: {
  month: DashboardMonth
  /** The month is over, so nothing is "yet" to come. */
  past: boolean
  previous: DashboardMonth | null
  anchor: string
  className?: string
}) {
  const { openNewOfType } = useTransactionSheet()
  const rows = spendingRows(month, previous, anchor)
  const name = monthName(month.key)
  return (
    <DashboardSection title="Spending Breakdown" sub={name} href="/categories" link="See all" className={className}>
      {rows.length === 0 ? (
        <DashboardEmpty
          action={(
            <Button type="button" variant="secondary" onClick={() => openNewOfType('EXPENSE')}>
              <Plus className="size-4" aria-hidden="true" />
              Add expense
            </Button>
          )}
        >
          No expenses in {name}{past ? '' : ' yet'}
        </DashboardEmpty>
      ) : (
        <ul key={month.key} className="motion-swap mt-3 grid gap-2 md:max-wide:grid-cols-2">
          {rows.map((r) => {
            const color = r.color ?? 'hsl(var(--neutral))'
            return (
              <li key={r.name} className={cn(DASHBOARD_ROW, 'min-w-0 md:max-wide:first:col-span-2')}>
                <span
                  className="flex size-12 shrink-0 items-center justify-center rounded-full"
                  style={{ background: `conic-gradient(${color} ${r.share}%, color-mix(in srgb, ${color} 22%, transparent) 0)` }}
                >
                  <b className="tabular size-[38px] rounded-full bg-card text-center text-[11px] font-semibold leading-[38px]">{r.share}%</b>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium leading-normal">{r.name}</div>
                  <div className="tabular truncate text-[12px] leading-normal text-muted-foreground">{r.change}</div>
                </div>
                <div className="tabular shrink-0 text-[13.5px] font-medium">{fmtAnchor(r.value, anchor)}</div>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardSection>
  )
}
