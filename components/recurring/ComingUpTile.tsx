'use client'

import { useState } from 'react'
import { Segmented } from '@/components/ui/segmented'
import { readableOn } from '@/lib/colors'
import { fmtAnchor } from '@/lib/format'
import { comingDays, comingSummary, dueText, type OverviewRule, type RecurringFilter } from '@/lib/recurring/overview'
import { cn } from '@/lib/utils'

const SPANS = [{ label: '7 days', value: 7 }, { label: '30 days', value: 30 }]
/** Small enough for a tile, and still 44px to tap. */
export const TILE_SWITCH = '[&>button]:after:block'
const WORD: Record<RecurringFilter, string> = { ALL: 'charge', INCOME: 'payment', EXPENSE: 'charge', SAVINGS: 'transfer' }

const dayName = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

/** The pictures' text: who is due and when. */
function namesOf(days: ReturnType<typeof comingDays>): string {
  return days.flatMap((day, i) => day.rules.map((r) => `${r.name} ${dueText(i)}`)).join(', ') || 'nothing due'
}

export function ComingUpTile({ rules, filter, today, anchor }: { rules: OverviewRule[]; filter: RecurringFilter; today: string; anchor: string }) {
  const [span, setSpan] = useState(7)
  return (
    <li className="calm-card col-span-2 flex flex-col pt-3.5 pr-4 pb-4 pl-[18px] md:pr-[18px] md:pl-5">
      <div className="flex items-center justify-between gap-3 text-[13px] leading-5 font-medium">
        <h2>Coming up</h2>
        <Segmented label="How far ahead" options={SPANS} value={span} onChange={setSpan} className={TILE_SWITCH} />
      </div>
      <div key={`${span}-${filter}`} className="motion-swap mt-auto">
        {span === 7 ? <Week rules={rules} today={today} /> : <Month rules={rules} filter={filter} today={today} anchor={anchor} />}
      </div>
    </li>
  )
}

function Week({ rules, today }: { rules: OverviewRule[]; today: string }) {
  const days = comingDays(rules, today, 7)
  return (
    <div role="img" aria-label={`Next 7 days: ${namesOf(days)}`} className="grid grid-cols-8 gap-x-1.5">
      {days.map((day, i) => {
        const color = day.rules[0]?.category.color
        return (
          <div key={day.date} className="flex flex-col items-center gap-[5px]">
            <span className="text-[12px] leading-[14px] text-muted-foreground">{dayName(day.date, { weekday: 'short' })}</span>
            <b
              className={cn(
                'tabular flex h-[50px] w-full max-w-[38px] items-center justify-center rounded-full text-[15px] font-semibold tracking-[-0.02em] outline-2 -outline-offset-2 outline-transparent',
                !color ? 'bg-secondary' : readableOn(color) === 'dark' ? 'text-foreground dark:text-background' : 'text-background dark:text-foreground',
                i === 0 && 'outline-foreground',
              )}
              style={color ? { background: color } : undefined}
            >
              {Number(day.date.slice(8))}
            </b>
          </div>
        )
      })}
    </div>
  )
}

/** The same 30 days and the same total as the Dashboard, so under All it counts expenses only. */
function Month({ rules, filter, today, anchor }: { rules: OverviewRule[]; filter: RecurringFilter; today: string; anchor: string }) {
  const counted = filter === 'ALL' ? rules.filter((r) => r.kind === 'EXPENSE') : rules
  const days = comingDays(counted, today, 30)
  const { total, count, withoutFx } = comingSummary(counted, 30)
  const unknown = count > 0 && withoutFx === count
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
        <span className="tabular text-2xl leading-7 font-medium tracking-[-0.035em]">{unknown ? 'No rate' : fmtAnchor(total, anchor)}</span>
        <span className="tabular truncate text-[12.5px] leading-[18px] text-muted-foreground">
          {count} {WORD[filter]}{count === 1 ? '' : 's'}
          {withoutFx > 0 && !unknown && <span className="font-medium text-warning-ink">, {withoutFx} without FX</span>}
        </span>
      </div>
      <div role="img" aria-label={`Next 30 days: ${namesOf(days)}`} className="mt-2 mb-1 flex h-6 items-end justify-between">
        {days.map((day) => (
          <i
            key={day.date}
            className={cn('w-1.5 rounded-full', day.rules.length > 0 ? 'h-full' : 'h-[26%] bg-foreground/22')}
            style={day.rules.length > 0 ? { background: day.rules[0].category.color } : undefined}
          />
        ))}
      </div>
      <div aria-hidden className="tabular flex justify-between text-[12.5px] leading-4 text-muted-foreground">
        <span>Today</span>
        <span>{dayName(days[30].date, { day: 'numeric', month: 'short' })}</span>
      </div>
    </>
  )
}
