import type { CSSProperties } from 'react'
import { ArrowDown, Plus } from 'lucide-react'
import { BigAmount } from '@/components/finance/BigAmount'
import { Button } from '@/components/ui/button'
import { monthName } from '@/lib/dashboard/months'
import { fmtAnchor, fmtSigned } from '@/lib/format'
import type { YearColumn } from '@/lib/savings/year'
import { cn } from '@/lib/utils'

/** The blue tile: what is saved by the chosen month's end, and a year of it. Each month is a button. */
export function SavingsHero({ headline, columns, month, anchor, canWithdraw, onMonth, onAdd, onWithdraw }: {
  headline: { label: string; figure: number; change: string }
  columns: YearColumn[]
  month: string
  anchor: string
  canWithdraw: boolean
  onMonth: (month: string) => void
  onAdd: () => void
  onWithdraw: () => void
}) {
  return (
    <li className="relative col-span-2 flex flex-col rounded-[26px] bg-tile px-5 pt-4 pb-4 text-tile-foreground md:col-span-4 md:px-6 md:pt-5 md:pb-5 wide:row-span-3">
      <h2 className="truncate text-sm leading-5 font-medium md:pr-[230px]">{headline.label}</h2>
      <div className="flex h-14 items-center [--fig:48px] md:h-[72px] md:[--fig:64px] wide:h-[86px] wide:[--fig:72px] min-[1360px]:[--fig:80px]">
        <BigAmount key={headline.label} value={headline.figure} anchor={anchor} className="motion-swap font-semibold" />
      </div>
      <p className="tabular mt-1.5 text-sm leading-5 font-medium" aria-live="polite">{headline.change}</p>

      <div className="mt-3.5 grid min-h-0 flex-1 grid-cols-12 gap-[5px] md:mt-5 md:gap-2" role="group" aria-label="Choose a month">
        {columns.map((c, i) => {
          const on = c.month === month
          const name = monthName(c.month)
          return (
            <button
              key={c.month}
              type="button"
              aria-pressed={on}
              aria-label={`${name}, ${c.net === 0 ? 'no change' : fmtSigned(c.net, anchor)}, ${fmtAnchor(c.after, anchor)} after`}
              onClick={() => onMonth(c.month)}
              style={{ '--i': i } as CSSProperties}
              className="group/month flex min-h-0 min-w-0 flex-col gap-2 rounded-[7px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current md:rounded-xl"
            >
              <span className="flex min-h-0 w-full flex-1 items-end overflow-hidden" aria-hidden="true">
                <i
                  className={cn(
                    'motion-bar-y w-full rounded-[7px] bg-current transition-[height,opacity] duration-300 ease-out motion-reduce:transition-none md:rounded-xl',
                    !on && 'opacity-[.42] group-hover/month:opacity-60',
                  )}
                  style={{ height: `${c.height}%` }}
                />
              </span>
              <span className={cn('w-full text-center text-[12.5px] leading-4', on && 'font-semibold')} aria-hidden="true">
                <span className="md:hidden">{name[0]}</span>
                <span className="max-md:hidden">{name.slice(0, 3)}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2 md:absolute md:top-5 md:right-[22px] md:mt-0 md:flex">
        <Button variant="tile" icon={Plus} onClick={onAdd} aria-label="Add to savings">Add</Button>
        <Button variant="tile-quiet" icon={ArrowDown} onClick={onWithdraw} disabled={!canWithdraw}>Withdraw</Button>
      </div>
    </li>
  )
}
