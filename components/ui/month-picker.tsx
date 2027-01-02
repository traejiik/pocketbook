'use client'

import { useRef, useState, type RefObject } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger, POPOVER_PANEL } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from '@/components/ui/sheet'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { cn } from '@/lib/utils'

const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const date = new Date(Date.UTC(2000, i, 1))
  const name = (month: 'short' | 'long') => date.toLocaleDateString('en-GB', { month, timeZone: 'UTC' })
  return { number: String(i + 1).padStart(2, '0'), short: name('short').slice(0, 3), long: name('long') }
})

interface MonthPickerProps {
  /** Months are `YYYY-MM`. */
  month: string
  /** The earliest month to offer. Without one, any earlier year can be opened. */
  first?: string
  last: string
  onPick: (month: string) => void
}

/** The page's month as its title: pressing it opens the months of a year. `phoneTitle` is for a row without room for the whole name. */
export function MonthPicker({ title, phoneTitle, className, ...months }: MonthPickerProps & { title: string; phoneTitle?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const chosen = useRef<HTMLButtonElement>(null)

  const trigger = {
    className: cn(
      'group/month flex max-w-full min-w-0 items-center gap-1 rounded-full px-1.5 py-1 transition-colors wide:px-2.5 hover:bg-current/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current',
      className,
    ),
    children: <MonthTitle title={title} phoneTitle={phoneTitle} />,
  }
  const grid = (
    <MonthGrid
      {...months}
      chosen={chosen}
      onPick={(month) => {
        setOpen(false)
        if (month !== months.month) months.onPick(month)
      }}
    />
  )

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger {...trigger} />
        <SheetContent side="bottom">
          <SheetHeader title="Choose a month" />
          <div className="px-5 pt-1 pb-[max(env(safe-area-inset-bottom),1.25rem)]">{grid}</div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger {...trigger} />
      <PopoverContent sideOffset={8} initialFocus={chosen} className={cn(POPOVER_PANEL, 'w-[300px] p-4')}>
        <PopoverTitle className="sr-only">Choose a month</PopoverTitle>
        {grid}
      </PopoverContent>
    </Popover>
  )
}

/** The name and its arrow. The placeholders draw it too, so that nothing moves when the page lands. */
export function MonthTitle({ title, phoneTitle }: { title: string; phoneTitle?: string }) {
  return (
    <>
      <span className={cn('min-w-0 truncate', phoneTitle && 'max-md:hidden')}>{title}</span>
      {phoneTitle && <span className="whitespace-nowrap md:hidden">{phoneTitle}</span>}
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-60 transition-transform group-aria-expanded/month:rotate-180 wide:size-5" />
    </>
  )
}

export function MonthGrid({ month, first, last, onPick, chosen }: MonthPickerProps & { chosen: RefObject<HTMLButtonElement | null> }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)))
  return (
    <>
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Previous year" disabled={first !== undefined && year <= Number(first.slice(0, 4))} onClick={() => setYear(year - 1)}>
          <ChevronLeft className="size-5" />
        </Button>
        <span className="tabular text-[15px] font-semibold" aria-live="polite">{year}</span>
        <Button variant="ghost" size="icon" aria-label="Next year" disabled={year >= Number(last.slice(0, 4))} onClick={() => setYear(year + 1)}>
          <ChevronRight className="size-5" />
        </Button>
      </div>
      <div role="group" aria-label={`Months of ${year}`} className="mt-2 grid grid-cols-3 gap-1.5">
        {MONTHS.map(({ number, short, long }) => {
          const key = `${year}-${number}`
          const on = key === month
          return (
            <button
              key={key}
              ref={on ? chosen : undefined}
              type="button"
              aria-label={`${long} ${year}`}
              aria-pressed={on}
              disabled={key > last || (first !== undefined && key < first)}
              onClick={() => onPick(key)}
              className={cn(
                'h-12 rounded-full text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-35 md:h-11',
                on ? 'bg-primary text-primary-foreground' : 'enabled:hover:bg-foreground/8',
              )}
            >
              {short}
            </button>
          )
        })}
      </div>
    </>
  )
}
