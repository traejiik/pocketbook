'use client'

import { useRef } from 'react'
import { ChevronRight } from 'lucide-react'
import { TILE_SWITCH } from '@/components/recurring/ComingUpTile'
import { SmallRing } from '@/components/recurring/RuleRing'
import { SoonDot } from '@/components/recurring/SoonDot'
import { Segmented } from '@/components/ui/segmented'
import { fmtAnchor } from '@/lib/format'
import { isSoon } from '@/lib/recurring/countdown'
import { dueText, ringOf, type OverviewRule, type RuleCategory, type RuleGroup } from '@/lib/recurring/overview'
import { amountText, amountTone, convertedText, rhythmText, ruleLabel } from '@/lib/recurring/rule-text'
import { cn } from '@/lib/utils'

export type GroupId = RuleGroup['id']
const TITLES: Record<GroupId, string> = { subscriptions: 'Subscriptions', savings: 'Savings' }
/** More rules than this and the tile shows one fewer, with a button to the full list. */
export const TILE_ROWS = 4

/** Subscriptions and savings in one tile. With one of the two there is no switch. */
export function GroupTile({ groups, asking, shown, onShow, anchor, onPick, onOpen, onAll }: {
  groups: RuleGroup[]
  /** The categories to choose from while none holds subscriptions. */
  asking: RuleCategory[] | null
  shown: GroupId
  onShow: (id: GroupId) => void
  anchor: string
  onPick: (category: RuleCategory) => void
  onOpen: (rule: OverviewRule) => void
  onAll: (id: GroupId) => void
}) {
  const title = useRef<HTMLDivElement>(null)
  const ids: GroupId[] = [...(asking ? (['subscriptions'] as const) : []), ...groups.map((g) => g.id)]
  const id = ids.includes(shown) ? shown : ids[0]
  const group = groups.find((g) => g.id === id)

  return (
    <li className="calm-card col-span-2 row-span-2 flex flex-col px-[18px] pt-3.5 pb-3 md:px-5">
      <div ref={title} tabIndex={-1} className="flex min-h-[34px] items-center text-[13px] leading-5 font-medium outline-none">
        {ids.length > 1
          ? <Segmented label="Which group" fullWidth options={ids.map((value) => ({ value, label: TITLES[value], mark: groups.some((g) => g.id === value && g.rules.some((r) => isSoon(r.daysAway))) && <SoonDot /> }))} value={id} onChange={onShow} className={TILE_SWITCH} />
          : <h2>{TITLES[id]}</h2>}
      </div>
      {group
        ? <Rows key={id} group={group} anchor={anchor} onOpen={onOpen} onAll={onAll} />
        : asking && (
          <div className="motion-swap mt-[18px] flex min-h-0 flex-1 flex-col gap-3.5">
            <p className="text-[15px] leading-[22px] font-semibold tracking-[-0.01em] text-balance">Which category holds your subscriptions?</p>
            <div role="group" aria-label="Category" className="-m-1 flex min-h-0 flex-wrap content-start gap-2 overflow-y-auto p-1">
              {asking.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  // The buttons go once one is chosen, so the focus waits on the tile.
                  onClick={() => { title.current?.focus(); onPick(c) }}
                  className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-[13px] text-[13px] transition-colors after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-foreground/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <i aria-hidden className="size-2 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
    </li>
  )
}

function Rows({ group, anchor, onOpen, onAll }: { group: RuleGroup; anchor: string; onOpen: (rule: OverviewRule) => void; onAll: (id: GroupId) => void }) {
  const count = group.rules.length
  const visible = count > TILE_ROWS ? group.rules.slice(0, TILE_ROWS - 1) : group.rules
  return (
    <div className="motion-swap flex min-h-0 flex-1 flex-col">
      <GroupTotal group={group} anchor={anchor} className="mt-6 max-[374px]:mt-3" />
      <div className="-mx-2 mt-1.5 flex min-h-0 flex-1 flex-col">
        {visible.map((r) => <RuleRow key={r.id} rule={r} anchor={anchor} ring={count > 3 ? 36 : count === 3 ? 48 : 68} onOpen={onOpen} className="min-h-11 flex-1" />)}
        {count > TILE_ROWS && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Show all ${count} rules in ${group.title}`}
            onClick={() => onAll(group.id)}
            className="flex h-11 shrink-0 items-center justify-between rounded-[14px] px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            {count - visible.length} more
            <ChevronRight aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </div>
  )
}

/** What the group comes to in a month and in a year. */
export function GroupTotal({ group, anchor, className }: { group: RuleGroup; anchor: string; className?: string }) {
  const near = group.foreign ? '≈ ' : ''
  const small = 'text-[12.5px] leading-[18px] text-muted-foreground'
  if (group.withoutFx === group.rules.length) {
    return <div className={cn('text-[26px] leading-[34px] font-medium tracking-[-0.035em]', className)}>No rate</div>
  }
  return (
    <div className={cn('tabular flex flex-wrap items-baseline gap-x-[7px] whitespace-nowrap', className)}>
      <span className="text-[26px] leading-[34px] font-medium tracking-[-0.035em]">{near}{fmtAnchor(group.monthly, anchor)}</span>
      <span className={small}>a month</span>
      <span className={cn(small, 'ml-auto')}>{near}{fmtAnchor(group.monthly * 12, anchor)} a year</span>
      {group.withoutFx > 0 && <span className={cn(small, 'w-full font-medium text-warning-ink')}>{group.withoutFx} without FX</span>}
    </div>
  )
}

/** A rule in the group tile and in the full list. */
export function RuleRow({ rule, anchor, ring, onOpen, className }: {
  rule: OverviewRule
  anchor: string
  ring: number
  onOpen: (rule: OverviewRule) => void
  className?: string
}) {
  const converted = convertedText(rule, anchor)
  return (
    <button
      type="button"
      aria-label={ruleLabel(rule, anchor)}
      onClick={() => onOpen(rule)}
      className={cn('flex w-full items-center gap-3 rounded-[14px] px-2 text-left transition-colors hover:bg-foreground/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60', className)}
    >
      <SmallRing ring={ringOf(rule)} color={rule.category.color} size={ring} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13.5px] leading-5 font-medium"><span className="truncate">{rule.name}</span>{isSoon(rule.daysAway) && <SoonDot />}</span>
        <span className="tabular block truncate text-[12px] leading-[17px] text-muted-foreground">{rhythmText(rule)}, {dueText(rule.daysAway)}</span>
      </span>
      <span className="tabular shrink-0 text-right whitespace-nowrap">
        <span className={cn('block text-[13.5px] leading-[18px] font-medium', amountTone(rule))}>{amountText(rule)}</span>
        {converted && <span className={cn('block text-[12px] leading-[15px]', rule.value === null ? 'text-warning-ink' : 'text-muted-foreground')}>{converted}</span>}
      </span>
    </button>
  )
}
