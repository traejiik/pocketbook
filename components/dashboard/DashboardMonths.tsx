'use client'

import { useState, type ReactNode } from 'react'
import { ArrowUp } from 'lucide-react'
import { MonthBars } from '@/components/dashboard/MonthBars'
import { MonthFigures } from '@/components/dashboard/MonthFigures'
import { SpendingBreakdown } from '@/components/dashboard/SpendingBreakdown'
import { UnconvertedNote } from '@/components/dashboard/DashboardNotes'
import { BigAmount } from '@/components/finance/BigAmount'
import { PageLink } from '@/components/shell/PageLink'
import { PageTop } from '@/components/shell/PageTop'
import { isQuiet, monthName, type DashboardMonth } from '@/lib/dashboard/months'
import { fmtAnchor } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * The Dashboard, for one month at a time. Every month arrives with the page, so choosing
 * one changes the balance, the four figures and the spending together and asks the server
 * for nothing. `months` is oldest first; the oldest is only there to compare the next with.
 */
export function DashboardMonths({ months, anchor, notes, children }: {
  months: DashboardMonth[]
  anchor: string
  notes?: ReactNode
  /** The cards after Spending Breakdown, which do not follow the month. */
  children: ReactNode
}) {
  const shown = months.slice(1)
  const [chosen, setChosen] = useState(shown.length - 1)
  const month = shown[chosen]
  const name = monthName(month.key)
  const past = chosen < shown.length - 1

  return (
    <>
      <PageTop tone={month.balance !== null && month.balance < 0 ? 'orange' : 'green'}>
        <div className="mx-auto grid max-w-[1320px] gap-5 px-5 pt-3 pb-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-end md:gap-x-6 md:px-7 md:pt-5 md:pb-8 desk:gap-x-10">
          <div className="min-w-0 max-md:text-center" aria-live="polite">
            <div className="text-[15px] leading-normal text-[var(--top-sub)]">
              {past ? `Balance at the end of ${name}` : 'Balance'}
            </div>
            {month.balance === null ? <NoBalance /> : (
              <>
                <div className="mt-1.5 mb-4 [--fig:52px] md:mt-2.5 md:mb-5 md:[--fig:46px] desk:[--fig:60px] wide:[--fig:84px]">
                  <BigAmount value={month.balance} anchor={anchor} />
                </div>
                <Movement month={month} past={past} name={name} anchor={anchor} />
              </>
            )}
          </div>
          <MonthBars months={shown} chosen={chosen} onChoose={setChosen} anchor={anchor} />
        </div>
      </PageTop>

      <div className="relative bg-background max-md:-mt-[30px] max-md:rounded-t-[30px]">
        <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-[26px] pb-9 md:px-7 md:pt-7">
          <div className="mb-6 grid gap-2 empty:hidden">
            {notes}
            <UnconvertedNote count={month.unconvertible} anchor={anchor} />
          </div>
          <MonthFigures month={month} past={past} anchor={anchor} />
          <div className="mt-8 grid grid-cols-12 gap-x-5 gap-y-7">
            <SpendingBreakdown
              month={month}
              past={past}
              previous={months[chosen]}
              anchor={anchor}
              className="col-span-12 wide:col-span-4"
            />
            {children}
          </div>
        </div>
      </div>
    </>
  )
}

function Movement({ month, past, name, anchor }: { month: DashboardMonth; past: boolean; name: string; anchor: string }) {
  const pill = 'tabular inline-flex h-8 items-center gap-[7px] rounded-full bg-[var(--top-field)] px-3.5 text-[13px] font-medium whitespace-nowrap'
  if (isQuiet(month)) return <div className={pill}>Nothing logged in {name}{past ? '' : ' yet'}</div>
  const down = month.balanceNet < 0
  return (
    <div className={cn(pill, 'pl-[11px]')}>
      <ArrowUp className={cn('size-3.5', down && 'rotate-90')} aria-hidden="true" />
      {month.balanceNet > 0 ? '+' : ''}{fmtAnchor(month.balanceNet, anchor)} in {name}
    </div>
  )
}

function NoBalance() {
  return (
    <>
      <div className="mt-3 mb-1 text-[34px] font-medium leading-[1.15] tracking-[-0.035em] md:text-[32px] desk:text-[40px]">Not available</div>
      <p className="mb-4 text-[14px] leading-normal text-[var(--top-sub)]">The starting balance has no exchange rate.</p>
      <PageLink
        href="/settings/money"
        className="inline-flex h-11 items-center rounded-full bg-[var(--top-ink)] px-5 text-sm font-medium text-[var(--top-b)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        Add a rate
      </PageLink>
    </>
  )
}
