import type { CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { ComingUpTile, TILE_SWITCH } from '@/components/recurring/ComingUpTile'
import { NewRuleBar, NewRuleTile } from '@/components/recurring/RuleTiles'
import { amountWidth, Figure, Line, lineWidth, nameWidth, nothing, ROW, TwoLines } from '@/components/placeholders/parts'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { fitTiles } from '@/lib/recurring/tiles'
import { cn } from '@/lib/utils'

const FILTERS = ['All', 'Income', 'Expenses', 'Savings'].map((label) => ({ label, value: label }))
const GROUPS = ['Subscriptions', 'Savings'].map((label) => ({ label, value: label }))
const TILES = { group: true, singles: 6, plans: 1 }
const FITS = { wide: fitTiles(6, TILES), tablet: fitTiles(4, TILES), phone: fitTiles(2, TILES) }
const SPAN = 'min-w-0 md:col-[span_var(--tablet)] wide:col-[span_var(--wide)]'
const EDGE = 'top-[calc(100%-var(--d)-var(--g)-1px)]'

export function RecurringPlaceholder({ today, anchor }: { today: string; anchor: string }) {
  return (
    <div className="mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <div className="mb-3 flex h-[52px] items-center justify-between gap-2">
        <Segmented size="xl" options={FILTERS} value="All" onChange={nothing} className="max-md:flex max-md:w-full max-md:[&>button]:flex-1" />
        <Button variant="surface" icon={Plus} className="max-md:hidden">New rule</Button>
      </div>
      <ul className="grid auto-rows-[160px] grid-flow-dense grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3 wide:grid-cols-6">
        <Hero />
        <ComingUpTile rules={[]} filter="ALL" today={today} anchor={anchor} />
        <Group />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <li key={i} {...ROW} className="calm-card flex min-w-0 flex-col justify-between gap-2 px-4 py-3.5">
            <Ring className="size-[62px]" />
            <span className="block w-full min-w-0">
              <Line h={20} w={nameWidth(i)} />
              <Line h={22} w={amountWidth(i)} bar={12} />
              <Line h={17} w={nameWidth(i + 2) - 24} bar={9} />
            </span>
          </li>
        ))}
        <li
          {...ROW}
          className={cn(SPAN, 'calm-card col-span-2 flex flex-col px-[18px] py-3.5 md:px-5 md:py-[17px]')}
          style={{ '--wide': FITS.wide.planWidths[0], '--tablet': FITS.tablet.planWidths[0] } as CSSProperties}
        >
          <span className="flex w-full justify-between gap-3"><Line h={20} w={124} /><Line h={20} w={68} /></span>
          <Skeleton className="mt-3.5 h-3.5 w-full shrink-0 rounded-full" />
          <Line h={34} w={132} bar={20} className="mt-auto" />
          <Line h={18} w={176} bar={10} />
        </li>
        <NewRuleTile fits={FITS} onNew={nothing} />
      </ul>
      <NewRuleBar fits={FITS} onNew={nothing} />
    </div>
  )
}

function Hero() {
  return (
    <li className="relative col-span-2 row-span-2 text-tile-foreground [--d:174px] [--g:10px] md:col-span-4 md:row-span-3 md:[--d:332px] md:[--g:12px]">
      <i className="absolute inset-x-0 top-0 bottom-[calc(var(--d)+var(--g))] rounded-[26px] rounded-bl-none bg-tile" />
      <i className={cn('absolute bottom-0 left-0 right-[calc(var(--d)+var(--g))] rounded-b-[26px] bg-tile', EDGE)} />
      <i
        className={cn('absolute left-[calc(100%-var(--d)-var(--g)-1px)] size-[calc(var(--d)/2+var(--g)+1px)]', EDGE)}
        style={{ background: 'radial-gradient(circle at 100% 100%, transparent calc(var(--d) / 2 + var(--g)), var(--tile) calc(var(--d) / 2 + var(--g) + 0.7px))' }}
      />
      <div className="absolute inset-x-5 top-4 md:inset-x-[26px] md:top-5">
        <h2 className="text-sm leading-5 font-medium">Net each month</h2>
        <div className="flex h-[66px] items-center [--fig:58px] md:h-[72px] md:[--fig:62px] wide:h-[86px] wide:[--fig:80px]"><Figure tone="ink" em={4.2} /></div>
        <Line h={20} w={118} tone="ink" />
      </div>
      <div className="absolute bottom-[18px] left-5 w-[calc(100%-var(--d)-var(--g)-38px)] md:bottom-6 md:left-[26px] md:w-[calc(100%-var(--d)-var(--g)-52px)]">
        <div className="grid grid-cols-8 gap-1.5 max-md:hidden">
          {Array.from({ length: 40 }, (_, i) => <Skeleton key={i} tone="ink" className="h-[30px] rounded-[9px]" />)}
        </div>
        <Skeleton tone="ink" className="h-4 rounded-[5px] md:hidden" />
        <ul className="mt-2.5 grid gap-[3px] text-[12.5px] leading-4 md:mt-5 md:gap-1 md:text-[13.5px] md:leading-[22px]">
          {[46, 62, 54].map((w) => (
            <li key={w} className="grid grid-cols-[9px_auto] items-center gap-x-[7px] md:grid-cols-[9px_1fr_auto]">
              <Skeleton tone="ink" className="size-[9px] rounded-[3px]" />
              <span className="flex h-4 items-center md:h-[22px]"><Skeleton tone="ink" className="h-2.5 rounded-full" style={{ width: w }} /></span>
              <span className="flex h-4 items-center max-md:col-start-2 md:h-[22px]"><Skeleton tone="ink" className="h-2.5 w-[72px] max-w-full rounded-full" /></span>
            </li>
          ))}
        </ul>
      </div>
      <Ring className="!absolute right-0 bottom-0 size-[var(--d)] rounded-full bg-card text-foreground">
        <span className="text-[11.5px] leading-[14px] md:text-[15px] md:leading-5">Next up</span>
        <Skeleton className="my-1 h-[39px] w-16 rounded-[14px] md:my-3.5 md:h-[97px] md:w-[146px] md:rounded-[28px]" />
        <Skeleton className="h-2.5 w-8 rounded-full" />
        <Skeleton className="mt-2.5 h-2.5 w-20 rounded-full md:mt-6 md:h-3.5 md:w-36" />
        <Skeleton className="mt-1.5 h-2.5 w-14 rounded-full md:mt-3 md:h-3.5 md:w-24" />
      </Ring>
    </li>
  )
}

function Group() {
  return (
    <li className="calm-card col-span-2 row-span-2 flex flex-col px-[18px] pt-3.5 pb-3 md:px-5">
      <div className="flex min-h-[34px] items-center text-[13px] leading-5 font-medium">
        <Segmented fullWidth options={GROUPS} value="Subscriptions" onChange={nothing} className={TILE_SWITCH} />
      </div>
      <div className="mt-6 flex items-baseline gap-x-[7px] whitespace-nowrap max-[374px]:mt-3">
        <span className="text-[26px] leading-[34px]"><Skeleton className="inline-block h-5 w-28 rounded-lg" /></span>
        <span className="text-[12.5px] leading-[18px] text-muted-foreground">a month</span>
        <Skeleton className="ml-auto h-2.5 w-[92px] rounded-full" />
      </div>
      <div className="-mx-2 mt-1.5 flex min-h-0 flex-1 flex-col">
        {[0, 1].map((i) => (
          <div key={i} className="flex min-h-11 w-full flex-1 items-center gap-3 px-2">
            <Ring className="size-[68px]" />
            <TwoLines top={20} sub={17} widths={[nameWidth(i), lineWidth(i)]} />
            <Line h={18} w={amountWidth(i)} className="shrink-0" />
          </div>
        ))}
      </div>
    </li>
  )
}

/** As `RuleRing`, with nothing to count yet. */
function Ring({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn('relative block shrink-0', className)}>
      <svg viewBox="0 0 100 100" className="placeholder-fade absolute inset-0 size-full">
        <circle cx="50" cy="50" r="46" fill="none" strokeWidth="8" className="stroke-foreground/11" />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
    </span>
  )
}
