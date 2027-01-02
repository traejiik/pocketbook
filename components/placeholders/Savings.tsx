import type { CSSProperties } from 'react'
import { ArrowDown, ChevronRight, Plus } from 'lucide-react'
import { amountWidth, Figure, Line, nameWidth, ROW } from '@/components/placeholders/parts'
import { Button } from '@/components/ui/button'
import { PICKER_ON, PICKER_OPTION, PICKER_TRACK } from '@/components/ui/picker'
import { Skeleton } from '@/components/ui/skeleton'
import { monthName } from '@/lib/dashboard/months'
import { shiftMonthKey } from '@/lib/format'
import { fitPots } from '@/lib/savings/tiles'
import { cn } from '@/lib/utils'

/** Two pots and a jar. */
const COUNT = { pots: 2, jars: 1 }
const [PHONE, TABLET, WIDE] = [fitPots(2, COUNT), fitPots(4, COUNT), fitPots(6, COUNT)]
const SPAN = 'min-w-0 col-[span_var(--phone)] md:col-[span_var(--tablet)] wide:col-[span_var(--wide)]'
const span = (phone: number, tablet: number, wide: number) => ({ '--phone': phone, '--tablet': tablet, '--wide': wide }) as CSSProperties
const NEW = 'flex items-center justify-center gap-2 rounded-[26px] border-[1.5px] border-dashed border-foreground/26 text-[13.5px] font-medium text-muted-foreground'
const COLUMNS = 'grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 px-5 md:grid-cols-[18px_minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] desk:grid-cols-[18px_minmax(0,2fr)_repeat(4,minmax(0,1fr))] md:px-6'

export function SavingsPlaceholder({ today }: { today: string }) {
  const months = Array.from({ length: 12 }, (_, i) => monthName(shiftMonthKey(today.slice(0, 7), i - 11)))
  return (
    <div className="mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <ul className="grid auto-rows-[160px] grid-cols-2 grid-rows-[440px] gap-2.5 md:grid-cols-4 md:gap-3 wide:auto-rows-[139px] wide:grid-cols-6 wide:grid-rows-none">
        <li className="relative col-span-2 flex flex-col rounded-[26px] bg-tile px-5 pt-4 pb-4 text-tile-foreground md:col-span-4 md:px-6 md:pt-5 md:pb-5 wide:row-span-3">
          <h2 className="truncate text-sm leading-5 font-medium md:pr-[230px]">Total saved</h2>
          <div className="flex h-14 items-center [--fig:48px] md:h-[72px] md:[--fig:64px] wide:h-[86px] wide:[--fig:72px] min-[1360px]:[--fig:80px]"><Figure tone="ink" em={4.2} /></div>
          <Line h={20} w={152} tone="ink" className="mt-1.5" />
          <div className="mt-3.5 grid min-h-0 flex-1 grid-cols-12 gap-[5px] md:mt-5 md:gap-2">
            {months.map((name, i) => (
              <span key={name} className="flex min-h-0 min-w-0 flex-col gap-2">
                <span className="flex min-h-0 w-full flex-1 items-end"><Skeleton tone="ink" className="h-1/2 w-full rounded-[7px] md:rounded-xl" /></span>
                <span className={cn('w-full text-center text-[12.5px] leading-4', i === 11 && 'font-semibold')}>
                  <span className="md:hidden">{name[0]}</span>
                  <span className="max-md:hidden">{name.slice(0, 3)}</span>
                </span>
              </span>
            ))}
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2 md:absolute md:top-5 md:right-[22px] md:mt-0 md:flex">
            <Button variant="tile" icon={Plus}>Add</Button>
            <Button variant="tile-quiet" icon={ArrowDown}>Withdraw</Button>
          </div>
        </li>

        {[0, 1, 2].map((i) => {
          const jar = i >= COUNT.pots
          return (
            <li key={i} className={SPAN} style={span(PHONE.widths[i], TABLET.widths[i], WIDE.widths[i])}>
              <div className={cn('flex size-full flex-col px-[18px] py-3.5 md:px-5 md:py-4', jar ? 'rounded-[26px] border-[1.5px] border-border' : 'calm-card')}>
                <span className="flex w-full justify-between gap-2"><Line h={20} w={nameWidth(i)} />{!jar && <Line h={20} w={26} />}</span>
                <Line h={32} w={jar ? 92 : 124} bar={19} />
                {!jar && <Skeleton className="mt-auto mb-2 h-3.5 w-full shrink-0 rounded-full" />}
                {jar ? <span className="mt-auto truncate text-[12.5px] leading-[18px] text-muted-foreground">Not in savings</span> : <Line h={18} w={138} bar={9} />}
              </div>
            </li>
          )
        })}
        <li
          className={cn(
            SPAN, 'wide:row-[span_var(--rows)]',
            PHONE.add ? 'max-md:block' : 'max-md:hidden',
            TABLET.add ? 'md:max-wide:block' : 'md:max-wide:hidden',
            WIDE.add ? 'wide:block' : 'wide:hidden',
          )}
          style={{ ...span(PHONE.add?.[0] ?? 1, TABLET.add?.[0] ?? 1, WIDE.add?.[0] ?? 1), '--rows': WIDE.add?.[1] ?? 1 } as CSSProperties}
        >
          <span className={cn(NEW, 'size-full')}><Plus className="size-[18px]" />New pot</span>
        </li>
      </ul>

      <section className="calm-card mt-2.5 overflow-hidden md:mt-3">
        <div className="flex items-center justify-between gap-x-6 gap-y-2.5 px-5 pt-4 pb-3.5 max-md:flex-col max-md:items-stretch md:px-6 md:pr-4">
          <h2 className="text-[15px] leading-6 font-semibold tracking-tight">History</h2>
          <div className={cn('flex min-w-0 overflow-hidden', PICKER_TRACK)}>
            {['Total savings', 84, 42, 48].map((option) => (
              <span
                key={option}
                className={cn(PICKER_OPTION, 'flex items-center justify-center', 'h-[34px] shrink-0 px-3.5 text-[12.5px] font-medium whitespace-nowrap max-md:grow max-md:px-2.5 desk:h-8 desk:text-[13px]', option === 'Total savings' && PICKER_ON)}
              >
                {typeof option === 'string' ? option : <Skeleton className="h-2.5 rounded-full" style={{ width: option }} />}
              </span>
            ))}
          </div>
        </div>
        <div className={cn(COLUMNS, 'border-b border-border/60 pb-2 text-[13px] text-muted-foreground max-md:hidden')}>
          <span /><span>Month</span>
          <span className="text-right">In</span><span className="text-right">Out</span>
          <span className="text-right">Net</span><span className="text-right">Total after</span>
        </div>
        <ul className="text-[13px] max-md:border-t max-md:border-border/60 desk:text-sm">
          {months.map((name, i) => (
            <li key={name} className="border-b border-border/60 last:border-b-0">
              <div {...ROW} className={cn(COLUMNS, 'min-h-[60px] py-2 md:min-h-[52px]')}>
                <ChevronRight className={cn('size-4 text-muted-foreground', i === 0 && 'rotate-90')} />
                <span className="min-w-0"><Line h={20} w={nameWidth(i) + 8} /><Line h={18} w={148} bar={9} className="md:hidden" /></span>
                <Line h={20} w={72} className="justify-end max-md:hidden" />
                <Line h={20} w={14} className="justify-end max-md:hidden" />
                <Line h={20} w={72} className="justify-end" />
                <Line h={20} w={amountWidth(i)} className="justify-end max-md:hidden" />
              </div>
              {i === 0 && (
                <div className="bg-foreground/[.03] py-1">
                  {[0, 1].map((row) => (
                    <div key={row} {...ROW} className={cn(COLUMNS, 'min-h-[52px] py-1.5 desk:min-h-11')}>
                      <span />
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Skeleton className="h-2.5 w-10 shrink-0 rounded-full max-desk:hidden" />
                        <Skeleton className="size-2.5 shrink-0 rounded-[4px]" />
                        <span className="min-w-0"><Line h={20} w={nameWidth(row + 5)} /><Line h={18} w={92} bar={9} className="desk:hidden" /></span>
                      </span>
                      <Line h={20} w={72} className="justify-end" />
                    </div>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
