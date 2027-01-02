import type { CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { RuleRing } from '@/components/recurring/RuleRing'
import { SoonDot } from '@/components/recurring/SoonDot'
import { isSoon } from '@/lib/recurring/countdown'
import { dueRing, type OverviewRule } from '@/lib/recurring/overview'
import { amountText, amountTone, convertedText, planText, rhythmText, ruleLabel } from '@/lib/recurring/rule-text'
import type { TileFit } from '@/lib/recurring/tiles'
import { cn } from '@/lib/utils'

/** The same grid at its three sizes: six columns, four, and two on phones. */
export type GridFits = { wide: TileFit; tablet: TileFit; phone: TileFit }

const TILE = 'calm-card size-full text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
/** How many columns a tile takes. The screen picks which of the two counts. */
const SPAN = 'motion-swap min-w-0 md:col-[span_var(--tablet)] wide:col-[span_var(--wide)]'
const span = (wide: number, tablet: number) => ({ '--wide': wide, '--tablet': tablet }) as CSSProperties

export function SingleTile({ rule, first, fits, anchor, onOpen }: {
  rule: OverviewRule
  first: boolean
  fits: GridFits
  anchor: string
  onOpen: (rule: OverviewRule) => void
}) {
  const ring = dueRing(rule)
  const note = convertedText(rule, anchor) ?? (rule.cycle === 'MONTHLY' && rule.cycleInterval === 1 ? rule.category.name : rhythmText(rule))
  const size = ring.value.length > 4 ? 'text-[13px]' : ring.value.length > 3 ? 'text-[14px]' : 'text-base'
  return (
    <li className={SPAN} style={first ? span(fits.wide.firstSingle, fits.tablet.firstSingle) : span(1, 1)}>
      <button type="button" aria-label={ruleLabel(rule, anchor)} onClick={() => onOpen(rule)} className={cn(TILE, 'flex flex-col justify-between gap-2 px-4 py-3.5')}>
        <RuleRing fill={ring.fill} color={rule.category.color} width={8} className="size-[62px]">
          <b className={cn('tabular leading-[17px] font-semibold tracking-[-0.03em]', size, ring.soon && 'text-warning-ink')}>{ring.value}</b>
          {ring.unit && <span className="text-[11px] leading-3 text-muted-foreground">{ring.unit}</span>}
        </RuleRing>
        <span className="block w-full min-w-0">
          <span className="flex items-center gap-1.5 text-[13.5px] leading-5 font-medium"><span className="truncate">{rule.name}</span>{isSoon(rule.daysAway) && <SoonDot />}</span>
          <span className={cn('tabular block text-[15px] leading-[22px] font-medium whitespace-nowrap', amountTone(rule))}>{amountText(rule)}</span>
          <span className={cn('tabular block truncate text-[12px] leading-[17px]', rule.value === null ? 'text-warning-ink' : 'text-muted-foreground')}>{note}</span>
        </span>
      </button>
    </li>
  )
}

/** Above this the parts are thinner than the gaps between them. */
const MAX_PARTS = 36

export function PlanTile({ rule, index, fits, anchor, today, onOpen }: {
  rule: OverviewRule
  index: number
  fits: GridFits
  anchor: string
  today: string
  onOpen: (rule: OverviewRule) => void
}) {
  const total = rule.installmentTotal ?? 0
  const paid = Math.min(total, rule.installmentPaid ?? 0)
  const { left, rest } = planText(rule, today)
  const converted = convertedText(rule, anchor)
  const { color } = rule.category
  return (
    <li className={cn(SPAN, 'col-span-2')} style={span(fits.wide.planWidths[index], fits.tablet.planWidths[index])}>
      <button type="button" aria-label={ruleLabel(rule, anchor)} onClick={() => onOpen(rule)} className={cn(TILE, 'flex flex-col px-[18px] py-3.5 md:px-5 md:py-[17px]')}>
        <span className="flex w-full items-start justify-between gap-3 text-[13px] leading-5 font-medium">
          <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">{rule.name}</span>{isSoon(rule.daysAway) && <SoonDot />}</span>
          <span className="tabular shrink-0 text-right whitespace-nowrap">
            <span className={cn('block', amountTone(rule))}>{amountText(rule)}</span>
            {converted && <span className={cn('block text-[12px] leading-[15px] font-normal', rule.value === null ? 'text-warning-ink' : 'text-muted-foreground')}>{converted}</span>}
          </span>
        </span>
        <span aria-hidden data-parts={total} className={cn('flex h-3.5 w-full shrink-0 gap-1 overflow-hidden rounded-full', converted ? 'mt-1.5' : 'mt-3.5', total > MAX_PARTS && 'bg-foreground/13')}>
          {total > MAX_PARTS
            ? <i style={{ background: color, width: `${(paid / total) * 100}%` }} />
            : Array.from({ length: total }, (_, i) => <i key={i} className={cn('flex-1', i >= paid && 'bg-foreground/13')} style={i < paid ? { background: color } : undefined} />)}
        </span>
        <span className="tabular mt-auto text-[26px] leading-[34px] font-medium tracking-[-0.035em] whitespace-nowrap">{left}</span>
        <span className="tabular w-full truncate text-[12.5px] leading-[18px] text-muted-foreground">{rest}</span>
      </button>
    </li>
  )
}

const NEW = 'flex w-full items-center justify-center gap-2 rounded-[26px] border-[1.5px] border-dashed border-foreground/26 text-[13.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

/** New rule where the grid would have a gap, and nowhere else. */
export function NewRuleTile({ fits, onNew }: { fits: GridFits; onNew: () => void }) {
  const { wide, tablet, phone } = fits
  if (!wide.add && !tablet.add && !phone.add) return null
  return (
    <li
      className={cn(
        SPAN, 'wide:row-[span_var(--rows)]',
        phone.add ? 'max-md:block' : 'max-md:hidden',
        tablet.add ? 'md:max-wide:block' : 'md:max-wide:hidden',
        wide.add ? 'wide:block' : 'wide:hidden',
      )}
      style={{ ...span(wide.add || 1, tablet.add || 1), '--rows': wide.addRows } as CSSProperties}
    >
      <button type="button" onClick={onNew} className={cn(NEW, 'h-full')}><Plus aria-hidden className="size-[18px]" />New rule</button>
    </li>
  )
}

/** On phones without a gap to fill, a slim one under the tiles. */
export function NewRuleBar({ fits, onNew }: { fits: GridFits; onNew: () => void }) {
  if (fits.phone.add) return null
  return <button type="button" onClick={onNew} className={cn(NEW, 'mt-2.5 h-16 md:hidden')}><Plus aria-hidden className="size-[18px]" />New rule</button>
}
