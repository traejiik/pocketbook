'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { BigAmount } from '@/components/finance/BigAmount'
import { PageTop } from '@/components/shell/PageTop'
import { MonthPicker } from '@/components/ui/month-picker'
import { fmtSigned, shiftMonthKey } from '@/lib/format'
import { trendPath } from '@/lib/transactions/ledger'

/** `trendPath` draws between 4 and 56, and that is all the chart shows. */
const down = (y: number) => `${((y - 4) / 52) * 100}%`

/** The month, what its rows on screen come to, and how that built up day by day. */
export function StatementTop({
  monthName, monthKey, lastMonth, onMonth, heading, total, missing, count, savings, steps, length, anchor,
}: {
  monthName: string
  monthKey: string
  /** The newest month to open. */
  lastMonth: string
  onMonth: (month: string) => void
  heading: { label: string; trend: string }
  total: number
  /** Rows left out of every figure because they have no exchange rate. */
  missing: number
  count: number
  /** Only savings are on screen, so money put aside counts up. */
  savings: boolean
  steps: number[]
  /** Days in the month; `steps` may stop earlier. */
  length: number
  anchor: string
}) {
  const path = trendPath(steps, length)
  const short = monthName.slice(0, 3)
  const sign = total < 0
    ? <span style={{ color: 'var(--top-blue-neg)' }}>−</span>
    : total > 0 && !savings ? <span style={{ color: 'var(--top-blue-pos)' }}>+</span> : ''
  const words = `${heading.trend.replace(/ Trend$/, '')} through ${monthName}, ending at ${fmtSigned(total, anchor)}. Highest ${fmtSigned(Math.max(0, ...steps), anchor)}, lowest ${fmtSigned(Math.min(0, ...steps), anchor)}.`

  return (
    <PageTop tone="blue">
      {/* Three shared lines: names, then the figure standing level with the chart's floor, then details. */}
      <div className="mx-auto grid max-w-[1320px] grid-cols-[auto_minmax(0,1fr)] gap-x-6 px-5 pt-2 pb-[54px] md:grid-cols-[290px_auto_minmax(0,1fr)] md:gap-x-7 md:px-7 md:pt-5 md:pb-8 wide:grid-cols-[400px_auto_minmax(0,1fr)] wide:gap-x-14">
        <div className="col-span-2 mb-[18px] flex items-center justify-between md:col-span-1 md:row-span-3 md:row-start-2 md:mb-0 md:gap-2 wide:gap-3.5">
          <MonthButton label="Previous month" onClick={() => onMonth(shiftMonthKey(monthKey, -1))}><ChevronLeft className="size-5" aria-hidden="true" /></MonthButton>
          <h2 className="min-w-0 text-[24px] font-medium leading-[1.1] tracking-[-0.045em] wide:text-[34px]" aria-live="polite"><MonthPicker title={monthName} month={monthKey} last={lastMonth} onPick={onMonth} /></h2>
          <MonthButton label="Next month" onClick={() => onMonth(shiftMonthKey(monthKey, 1))} disabled={monthKey >= lastMonth}><ChevronRight className="size-5" aria-hidden="true" /></MonthButton>
        </div>

        <div className="contents" aria-live="polite">
          <div className="col-start-1 row-start-2 max-w-[180px] truncate text-[13px] leading-5 text-[var(--top-sub)] md:col-start-2 wide:min-w-[216px] wide:max-w-[260px]">{heading.label}</div>
          <div className="col-start-1 row-start-3 self-baseline [--fig:27px] md:col-start-2 md:[--fig:30px] wide:[--fig:40px]">
            <BigAmount value={total} anchor={anchor} sign={sign} />
          </div>
          <div className="tabular col-start-1 row-start-4 mt-1 text-[13px] leading-5 text-[var(--top-sub)] md:col-start-2">
            {count} {count === 1 ? 'transaction' : 'transactions'}
            {missing > 0 && (
              <span className="max-md:block"><span className="max-md:hidden"> · </span>{missing} without a rate</span>
            )}
          </div>
        </div>

        <div className="col-start-2 row-start-2 truncate text-[13px] leading-5 text-[var(--top-sub)] md:col-start-3">{heading.trend}</div>
        <div className="relative col-start-2 row-start-3 mt-1 h-8 min-w-0 self-baseline md:col-start-3 md:h-9 wide:h-11" role="img" aria-label={words}>
          <div className="motion-wipe h-full">
            <svg
              key={`${monthKey} ${heading.label}`}
              viewBox="0 4 300 52"
              preserveAspectRatio="none"
              className="motion-swap block size-full overflow-visible"
              aria-hidden="true"
            >
              <path d={path.area} fill="currentColor" fillOpacity="0.14" />
              <path d={path.line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <i className="absolute inset-x-0 h-px bg-current opacity-30" style={{ top: down(path.zeroY) }} aria-hidden="true" />
          <i
            className="motion-pop absolute -mt-[4.5px] -ml-[4.5px] size-[9px] rounded-full bg-current"
            style={{ left: `${path.dotX / 3}%`, top: down(path.dotY) }}
            aria-hidden="true"
          />
        </div>
        <div className="tabular col-start-2 row-start-4 mt-1 flex justify-between text-[11.5px] leading-5 text-[var(--top-sub)] md:col-start-3" aria-hidden="true">
          <span>1 {short}</span>
          <span>{length} {short}</span>
        </div>
      </div>
    </PageTop>
  )
}

/** Drawn at 36px, or 32px where the row is narrow, with a 44px tap area. */
function MonthButton({ label, onClick, disabled, children }: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--top-field)] transition-opacity after:absolute after:-inset-1.5 hover:opacity-80 disabled:cursor-default disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current md:max-wide:size-8"
    >
      {children}
    </button>
  )
}
