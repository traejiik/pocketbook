import { BigAmount } from '@/components/finance/BigAmount'
import { monthChips, monthName, type DashboardMonth } from '@/lib/dashboard/months'
import { cn } from '@/lib/utils'

/** The chosen month in four figures, each with what it means under it. */
export function MonthFigures({ month, anchor }: { month: DashboardMonth; anchor: string }) {
  const chips = monthChips(month, anchor)
  const figures = [
    { label: 'Income', value: month.income, chip: chips.income, tone: '--income' },
    { label: 'Expenses', value: month.expense, chip: chips.expense, tone: '--expense' },
    { label: 'Net', value: month.net, chip: chips.net, tone: month.net < 0 ? '--expense' : '--income' },
    { label: 'Savings', value: month.savings, chip: chips.savings, tone: '--savings' },
  ]
  return (
    <section aria-label={`${monthName(month.key)} in figures`} className="grid grid-cols-2 gap-y-6 md:grid-cols-4">
      {figures.map((f, i) => (
        <div
          key={f.label}
          className={cn(
            'min-w-0 border-border max-md:pl-5 md:px-4 md:py-1 min-[1025px]:px-6',
            i === 0 ? 'max-md:pl-0 md:pl-0' : 'md:border-l',
            i % 2 === 0 ? 'max-md:pl-0' : 'max-md:border-l',
          )}
        >
          <div className="flex items-center gap-2 text-[13px] leading-5 text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ background: `hsl(var(${f.tone}))` }} aria-hidden="true" />
            {f.label}
          </div>
          <div className="mt-2 mb-3 flex h-[35px] items-center [--fig:26px] md:[--fig:24px] min-[1025px]:[--fig:26px] min-[1241px]:[--fig:32px]">
            <BigAmount value={f.value} anchor={anchor} />
          </div>
          <span
            className="tabular inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-tight"
            style={{ background: `hsl(var(${f.tone}) / 0.16)` }}
          >
            {f.chip}
          </span>
        </div>
      ))}
    </section>
  )
}
