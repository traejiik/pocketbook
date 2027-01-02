import type { CSSProperties } from 'react'
import { BigAmount } from '@/components/finance/BigAmount'
import { RuleRing } from '@/components/recurring/RuleRing'
import { SoonDot } from '@/components/recurring/SoonDot'
import { fmtAnchor } from '@/lib/format'
import { isSoon } from '@/lib/recurring/countdown'
import { dueRing, type OverviewRule, type RecurringFilter, type RecurringOverview } from '@/lib/recurring/overview'
import { amountText, amountTone, convertedText, paidText, ruleLabel } from '@/lib/recurring/rule-text'
import { cn } from '@/lib/utils'

const TITLE: Record<RecurringFilter, string> = { ALL: 'Net', INCOME: 'Income', EXPENSE: 'Expenses', SAVINGS: 'Savings' }
const KIND: Record<RecurringFilter, string> = { ALL: 'recurring', INCOME: 'income', EXPENSE: 'expense', SAVINGS: 'savings' }

/** The line under the figure. Shares are of income, so without any there is none to give. */
function shareText(overview: RecurringOverview, filter: RecurringFilter, anchor: string): string {
  const { income, incomeRules, net, expenses, savings } = overview
  if (incomeRules === 0) return 'No recurring income yet'
  if (filter === 'INCOME') return `from ${incomeRules} ${incomeRules === 1 ? 'rule' : 'rules'}`
  if (income <= 0) return 'No rate for your income'
  if (filter === 'ALL' && net < 0) return `More than your ${fmtAnchor(income, anchor)} income`
  const part = filter === 'EXPENSE' ? expenses : filter === 'SAVINGS' ? savings : net
  return `${Math.round((part / income) * 100)}% of ${fmtAnchor(income, anchor)}`
}

/**
 * The blue tile and, in the circle cut out of its corner, the next rule due. Three shapes
 * make the cut: a bar on top, a column on the left, and the curve where they meet.
 * `--d` is the dial's size and `--g` the gap round it.
 */
export function RecurringHero({ overview, filter, anchor, onOpen, onNew }: {
  overview: RecurringOverview
  filter: RecurringFilter
  anchor: string
  onOpen: (rule: OverviewRule) => void
  onNew: () => void
}) {
  const { shares, lead, withoutFx } = overview
  const figure = filter === 'INCOME' ? overview.income : filter === 'EXPENSE' ? overview.expenses : filter === 'SAVINGS' ? overview.savings : overview.net
  // With nothing to share out the blocks stay, faint.
  const blocks = shares.some((s) => s.blocks > 0) ? shares.flatMap((s) => Array<number>(s.blocks).fill(s.lit)) : Array<number>(40).fill(0.12)
  const edge = 'top-[calc(100%-var(--d)-var(--g)-1px)]'

  return (
    <li className="relative col-span-2 row-span-2 text-tile-foreground [--d:174px] [--g:10px] md:col-span-4 md:row-span-3 md:[--d:332px] md:[--g:12px]">
      <span aria-hidden>
        <i className="absolute inset-x-0 top-0 bottom-[calc(var(--d)+var(--g))] rounded-[26px] rounded-bl-none bg-tile" />
        <i className={cn('absolute bottom-0 left-0 right-[calc(var(--d)+var(--g))] rounded-b-[26px] bg-tile', edge)} />
        <i
          className={cn('absolute left-[calc(100%-var(--d)-var(--g)-1px)] size-[calc(var(--d)/2+var(--g)+1px)]', edge)}
          style={{ background: 'radial-gradient(circle at 100% 100%, transparent calc(var(--d) / 2 + var(--g)), var(--tile) calc(var(--d) / 2 + var(--g) + 0.7px))' }}
        />
      </span>

      <div className="absolute inset-x-5 top-4 md:inset-x-[26px] md:top-5">
        <h2 className="text-sm leading-5 font-medium">{TITLE[filter]} each month</h2>
        <div className="flex h-[66px] items-center [--fig:58px] md:h-[72px] md:[--fig:62px] wide:h-[86px] wide:[--fig:80px]">
          <BigAmount key={filter} value={figure} anchor={anchor} className="motion-swap font-semibold" />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-5 font-medium">
          <span className="tabular">{shareText(overview, filter, anchor)}</span>
          {withoutFx > 0 && (
            <span className="tabular h-6 rounded-full bg-tile-foreground px-2.5 text-[12.5px] leading-6 font-semibold text-tile">{withoutFx} without FX</span>
          )}
        </div>
      </div>

      <div className="absolute bottom-[18px] left-5 w-[calc(100%-var(--d)-var(--g)-38px)] md:bottom-6 md:left-[26px] md:w-[calc(100%-var(--d)-var(--g)-52px)]">
        <div aria-hidden className="grid grid-cols-8 gap-1.5 max-md:hidden">
          {blocks.map((lit, i) => <i key={i} className="h-[30px] rounded-[9px] bg-current transition-opacity duration-200 motion-reduce:transition-none" style={{ opacity: lit }} />)}
        </div>
        <div aria-hidden className="flex h-4 gap-[3px] md:hidden">
          {shares.map((s) => s.amount > 0 && <i key={s.name} className="min-w-1 rounded-[5px] bg-current transition-opacity duration-200 motion-reduce:transition-none" style={{ flexGrow: s.amount, opacity: s.lit }} />)}
        </div>
        <ul className="mt-2.5 grid gap-[3px] text-[12.5px] leading-4 md:mt-5 md:gap-1 md:text-[13.5px] md:leading-[22px]">
          {shares.map((s) => (
            <li key={s.name} className="grid grid-cols-[9px_auto] items-center gap-x-[7px] md:grid-cols-[9px_1fr_auto]">
              <i aria-hidden className="size-[9px] rounded-[3px] bg-current" style={{ opacity: s.lit }} />
              <span>{s.name}</span>
              <b className="tabular font-semibold whitespace-nowrap max-md:col-start-2">{fmtAnchor(s.amount, anchor)}</b>
            </li>
          ))}
        </ul>
      </div>

      {lead ? <Dial key={`${filter}-${lead.id}`} rule={lead} anchor={anchor} onOpen={onOpen} /> : (
        <button
          type="button"
          onClick={onNew}
          className={cn(DIAL, 'flex flex-col items-center justify-center border-[1.5px] border-dashed border-foreground/26 px-6 text-[13px] leading-[18px] hover:bg-card md:text-[15px] md:leading-6')}
        >
          <span className="text-balance text-muted-foreground">No {KIND[filter]} rules yet.</span>
          <span className="font-medium">Add one</span>
        </button>
      )}
    </li>
  )
}

const DIAL = 'motion-swap absolute right-0 bottom-0 size-[var(--d)] rounded-full text-center text-foreground transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60'

/** Days left, in the category's colour. A plan shows days here too; its tile has the count. */
function Dial({ rule, anchor, onOpen }: { rule: OverviewRule; anchor: string; onOpen: (rule: OverviewRule) => void }) {
  const ring = dueRing(rule)
  const small = 'text-[11.5px] leading-[14px] text-[color-mix(in_srgb,hsl(var(--foreground))_80%,var(--c))] md:text-[15px] md:leading-5'
  const converted = convertedText(rule, anchor)
  const paid = paidText(rule)
  const unit = rule.daysAway < 0 ? `by ${-rule.daysAway} ${rule.daysAway === -1 ? 'day' : 'days'}` : ring.unit
  // Words and long waits step down, so none of them reaches the ring.
  const scale = ring.unit === '' ? 0.5 : ring.value.length > 3 ? 0.62 : ring.value.length > 2 ? 0.8 : 1
  return (
    <button
      type="button"
      aria-label={`Next up: ${ruleLabel(rule, anchor)}`}
      onClick={() => onOpen(rule)}
      className={cn(DIAL, 'bg-[color-mix(in_srgb,var(--c)_15%,hsl(var(--card)))] [--n:46px] hover:bg-[color-mix(in_srgb,var(--c)_21%,hsl(var(--card)))] md:[--n:128px]')}
      style={{ '--c': rule.category.color } as CSSProperties}
    >
      <RuleRing fill={ring.fill} color={rule.category.color} width={8} className="size-full">
        <span className={small}>Next up</span>
        {/* Letter spacing takes its gap off after the last digit too, which sets the number to the right. */}
        <b className="tabular pr-[0.065em] leading-[0.9] font-semibold tracking-[-0.065em]" style={{ fontSize: `calc(var(--n) * ${scale})` }}>{ring.value}</b>
        {unit && <span className={small}>{unit}</span>}
        <span className="relative mt-1 max-w-[70%] text-[12.5px] leading-[17px] font-medium md:mt-3 md:max-w-[68%] md:text-[19px] md:leading-[26px]">
          <span className="block truncate">{rule.name}</span>
          {/* Beside the name, which stays in the middle. */}
          {isSoon(rule.daysAway) && <SoonDot className="absolute top-1/2 left-full ml-1 -translate-y-1/2 md:ml-2 md:size-[9px]" />}
        </span>
        <span className={cn('tabular text-[13px] leading-[17px] font-medium whitespace-nowrap md:text-[19px] md:leading-[26px]', amountTone(rule))}>{amountText(rule)}</span>
        {converted
          ? <span className={cn('tabular whitespace-nowrap', small, rule.value === null && 'text-warning-ink')}>{converted}</span>
          : paid && <span className={cn('tabular', small)}>{paid}</span>}
      </RuleRing>
    </button>
  )
}
