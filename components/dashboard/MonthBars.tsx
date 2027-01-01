import type { CSSProperties } from 'react'
import { fmtAnchor } from '@/lib/format'
import { monthName, type DashboardMonth } from '@/lib/dashboard/months'
import { cn } from '@/lib/utils'

const UP = 122
const DOWN = 80
const LEAST = 4

/** Income rises and expenses fall from one line, both on the same scale. Each month is a button. */
export function MonthBars({ months, chosen, onChoose, anchor }: {
  months: DashboardMonth[]
  chosen: number
  onChoose: (index: number) => void
  anchor: string
}) {
  const perUnit = Math.min(
    UP / Math.max(...months.map((m) => m.income), 1),
    DOWN / Math.max(...months.map((m) => m.expense), 1),
  )
  const height = (v: number) => (v > 0 ? Math.max(LEAST, v * perUnit) : 0)

  return (
    <div className="min-w-0">
      <div className="flex justify-center gap-[18px] text-[12.5px] leading-5 text-[var(--top-sub)] md:justify-end" aria-hidden="true">
        <span className="flex items-center gap-[7px]"><i className="size-2.5 rounded-[3px] bg-[var(--top-ink)]" />Income</span>
        <span className="flex items-center gap-[7px]"><i className="top-expense size-2.5 rounded-[3px]" />Expenses</span>
      </div>
      <div className="mt-2 grid grid-cols-6 gap-0.5 md:gap-1.5" role="group" aria-label="Choose a month">
        {months.map((m, i) => {
          const on = i === chosen
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={on}
              aria-label={`${monthName(m.key)}: income ${fmtAnchor(m.income, anchor)}, expenses ${fmtAnchor(m.expense, anchor)}`}
              onClick={() => onChoose(i)}
              style={{ '--i': i } as CSSProperties}
              className={cn(
                'min-w-0 rounded-[18px] pt-2.5 pb-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current motion-reduce:transition-none',
                on ? 'bg-[var(--top-field)]' : 'hover:bg-[var(--top-field)]',
              )}
            >
              <span className={cn('flex h-[122px] items-end justify-center overflow-hidden transition-opacity duration-150 motion-reduce:transition-none', !on && 'opacity-70')} aria-hidden="true">
                <i className="motion-bar-y w-[30px] max-w-[62%] rounded-[9px_9px_2px_2px] bg-[var(--top-ink)] md:w-[38px]" style={{ height: height(m.income) }} />
              </span>
              <span className={cn('mt-[3px] flex h-20 items-start justify-center overflow-hidden transition-opacity duration-150 motion-reduce:transition-none', !on && 'opacity-70 dark:opacity-100')} aria-hidden="true">
                <i className="motion-bar-down top-expense w-[30px] max-w-[62%] rounded-[2px_2px_9px_9px] md:w-[38px]" style={{ height: height(m.expense) }} />
              </span>
              <span className={cn('mt-2 block text-[12.5px] leading-[18px]', on ? 'font-semibold' : 'opacity-85')}>
                {monthName(m.key).slice(0, 3)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
