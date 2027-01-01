'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { BigAmount } from '@/components/finance/BigAmount'
import { PageTop } from '@/components/shell/PageTop'
import { fmtAnchor } from '@/lib/format'
import { trendPath } from '@/lib/transactions/ledger'

const signed = (v: number, anchor: string) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${fmtAnchor(Math.abs(v), anchor)}`

/** The month, what its rows on screen come to, and how that built up day by day. */
export function StatementTop({
  monthName, monthKey, isCurrentMonth, onPrev, onNext, heading, total, missing, count, savings, steps, length, anchor,
}: {
  monthName: string
  monthKey: string
  isCurrentMonth: boolean
  onPrev: () => void
  onNext: () => void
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
  const words = `${heading.trend.replace(/ Trend$/, '')} through ${monthName}, ending at ${signed(total, anchor)}. Highest ${signed(Math.max(0, ...steps), anchor)}, lowest ${signed(Math.min(0, ...steps), anchor)}.`

  return (
    <PageTop tone="blue">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-[18px] px-5 pt-2 pb-[54px] md:grid-cols-[290px_auto_minmax(0,1fr)] md:gap-x-7 md:px-7 md:pt-5 md:pb-8 wide:grid-cols-[400px_auto_minmax(0,1fr)] wide:gap-x-14">
        <div className="flex items-center justify-between max-md:col-span-2 md:gap-2 wide:gap-3.5">
          <MonthButton label="Previous month" onClick={onPrev}><ChevronLeft className="size-5" aria-hidden="true" /></MonthButton>
          <h2 className="truncate text-[24px] font-medium leading-[1.1] tracking-[-0.045em] md:text-[26px] wide:text-[34px]" aria-live="polite">{monthName}</h2>
          <MonthButton label="Next month" onClick={onNext} disabled={isCurrentMonth}><ChevronRight className="size-5" aria-hidden="true" /></MonthButton>
        </div>

        <div className="wide:min-w-[216px]" aria-live="polite">
          <div className="max-w-[180px] truncate text-[13px] leading-5 text-[var(--top-sub)] wide:max-w-[260px]">{heading.label}</div>
          <div className="flex h-9 items-center [--fig:27px] md:h-10 md:[--fig:30px] wide:h-12 wide:[--fig:40px]">
            <BigAmount value={total} anchor={anchor} sign={sign} />
          </div>
          <div className="tabular text-[13px] leading-5 text-[var(--top-sub)]">
            {count} {count === 1 ? 'transaction' : 'transactions'}
            {missing > 0 && (
              <span className="max-md:block"><span className="max-md:hidden"> · </span>{missing} without a rate</span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <div className="truncate text-[13px] leading-5 text-[var(--top-sub)]">{heading.trend}</div>
          <div className="relative mt-1 h-[60px]" role="img" aria-label={words}>
            <div className="motion-wipe">
              <svg
                key={`${monthKey} ${heading.label}`}
                viewBox="0 0 300 60"
                preserveAspectRatio="none"
                className="motion-swap block h-[60px] w-full"
                aria-hidden="true"
              >
                <path d={path.area} fill="currentColor" fillOpacity="0.14" />
                <path d={path.line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            <i className="absolute inset-x-0 h-px bg-current opacity-30" style={{ top: path.zeroY }} aria-hidden="true" />
            <i
              className="motion-pop absolute -mt-[4.5px] -ml-[4.5px] size-[9px] rounded-full bg-current"
              style={{ left: `${path.dotX / 3}%`, top: path.dotY }}
              aria-hidden="true"
            />
          </div>
          <div className="tabular mt-0.5 flex justify-between text-[11.5px] leading-4 text-[var(--top-sub)]" aria-hidden="true">
            <span>1 {short}</span>
            <span>{length} {short}</span>
          </div>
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
