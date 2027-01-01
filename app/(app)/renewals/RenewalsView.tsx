'use client'

import { useState, useMemo } from 'react'
import { Segmented } from '@/components/ui/segmented'
import { Empty } from '@/components/ui/empty'
import { CalendarIcon } from 'lucide-react'
import { TimelineStrip } from '@/components/finance/TimelineStrip'
import { AmountDisplay } from '@/components/finance/AmountDisplay'
import { fmtAnchor } from '@/lib/format'
import { cadenceLabel } from '@/lib/recurring/cadence'
import type { Cadence } from '@/lib/recurring/dates'
import { summariseRenewalHorizon } from '@/lib/recurring/renewals'

type Category = { id: string; name: string; color: string; kind: string }

type SerialisedRule = Cadence & {
  id: string
  name: string
  amount: number
  currency: string
  nextDue: string          // YYYY-MM-DD
  kind: string
  categoryId: string
  installmentPaid: number | null
  installmentTotal: number | null
  installmentEndsOn: string | null
  archived: boolean
  category: Category
}

interface RenewalItem {
  rule: SerialisedRule
  daysAway: number
  hufEquivalent: number | null
}

interface Props {
  renewals: RenewalItem[]
  anchorCurrency?: string
}

function groupKey(rule: SerialisedRule, grouping: 'week' | 'month') {
  const d = new Date(rule.nextDue)
  if (grouping === 'month') {
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  }
  const start = new Date(d)
  const day = start.getUTCDay()
  start.setUTCDate(d.getUTCDate() - (day === 0 ? 6 : day - 1))
  const end = new Date(start)
  end.setUTCDate(start.getUTCDate() + 6)
  return `${start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })} – ${end.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })}`
}

export function RenewalsView({ renewals, anchorCurrency = 'HUF' }: Props) {
  const [horizon, setHorizon] = useState<30 | 60 | 90>(60)
  const [grouping, setGrouping] = useState<'week' | 'month'>('week')

  const { items, total, unconvertibleOccurrences } = useMemo(
    () => summariseRenewalHorizon(renewals, horizon),
    [renewals, horizon],
  )

  const filtered = useMemo(() => items.map(item => ({
    ...item,
    repeatCount: item.rule.cycle === 'WEEKLY' && item.rule.cycleInterval <= 4 ? item.occurrences : 1,
  })), [items])
  const hasConvertedAmount = filtered.some(item => item.hufEquivalent !== null)
  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>()
    for (const item of filtered) {
      const key = groupKey(item.rule, grouping)
      const arr = map.get(key) ?? []
      arr.push(item)
      map.set(key, arr)
    }
    return map
  }, [filtered, grouping])

  const timelineEvents = filtered.map((r) => ({
    id: r.rule.id,
    name: r.rule.name,
    daysAway: r.daysAway,
    categoryColor: r.rule.category.color,
    hufEquivalent: r.hufEquivalent,
    repeatCount: r.repeatCount,
  }))

  return (
    <div className="motion-rise px-4 lg:px-7 pb-9 pt-1 space-y-4 max-w-[1320px] mx-auto">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-[12.5px] text-muted-foreground">
          {filtered.length} renewals · {filtered.length > 0 && !hasConvertedAmount
            ? `FX unavailable for the next ${horizon} days`
            : <><span className="tabular">{fmtAnchor(total, anchorCurrency)}</span> due in next {horizon} days</>}
          {unconvertibleOccurrences > 0 && (
            <span className="block text-warning-ink">
              {unconvertibleOccurrences} charge{unconvertibleOccurrences === 1 ? '' : 's'} excluded from the total because exchange rates are missing.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            options={[
              { label: '30d', value: 30 as const },
              { label: '60d', value: 60 as const },
              { label: '90d', value: 90 as const },
            ]}
            value={horizon}
            onChange={setHorizon}
          />
          <Segmented
            options={[
              { label: 'By week',  value: 'week' as const },
              { label: 'By month', value: 'month' as const },
            ]}
            value={grouping}
            onChange={setGrouping}
          />
        </div>
      </div>

      <TimelineStrip events={timelineEvents} horizon={horizon} anchorCurrency={anchorCurrency} />

      <div className="space-y-5">
        {[...groups.entries()].map(([key, list]) => {
          // A rule with no FX path is left out of the subtotal and counted beside it,
          // never added as zero, matching the page headline.
          const subTotal = list.reduce((s, r) => s + (r.hufEquivalent ?? 0), 0)
          const missingFx = list.filter(r => r.hufEquivalent === null).length
          return (
            <div key={key}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-[13px] font-semibold tracking-tight">{key}</h2>
                  <span className="text-[11px] text-muted-foreground">· {list.length} renewals</span>
                </div>
                <div className="text-[12px] tabular text-foreground/85">
                  Next charges · {missingFx < list.length ? fmtAnchor(subTotal, anchorCurrency) : 'FX unavailable'}
                  {missingFx > 0 && missingFx < list.length && (
                    <span className="text-warning-ink"> · {missingFx} without FX</span>
                  )}
                </div>
              </div>
              <div className="calm-card divide-y divide-border/40 overflow-hidden">
                {list.map(({ rule, daysAway, hufEquivalent, repeatCount }) => (
                  <div
                    key={rule.id}
                    className="grid grid-cols-[52px_1fr_auto] sm:grid-cols-[60px_1fr_140px_140px] items-center px-4 py-3 hover:bg-accent/40 transition-colors"
                  >
                    <div className="flex justify-center sm:justify-start">
                      <div className="w-9 h-9 rounded-[10px] bg-secondary/70 flex flex-col items-center justify-center shrink-0">
                        <div className="text-[8.5px] uppercase mono text-muted-foreground leading-none">
                          {new Date(rule.nextDue).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}
                        </div>
                        <div className="text-[12.5px] font-semibold tabular leading-none mt-0.5">
                          {new Date(rule.nextDue).getUTCDate()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ background: rule.category.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium truncate">{rule.name}</div>
                        <div className="text-[11px] text-muted-foreground capitalize">
                          {cadenceLabel(rule)} · {rule.category.name}
                          {repeatCount > 1 && (
                            <span className="ml-1.5 inline-block rounded-md bg-secondary px-1.5 py-0.5 text-[10px] tabular normal-case">
                              ×{repeatCount} in {horizon}d
                            </span>
                          )}
                          {rule.installmentTotal
                            ? ` · ${rule.installmentPaid ?? 0}/${rule.installmentTotal}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    {/* Amount — always; mobile folds daysAway below */}
                    <div className="text-right">
                      <AmountDisplay
                        value={Number(rule.amount)}
                        currency={rule.currency as 'HUF' | 'USD' | 'EUR' | 'GBP'}
                        tone="expense"
                        size="sm"
                      />
                      <div className={`sm:hidden text-[10px] mt-0.5 ${daysAway < 0 ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                        {daysAway < 0 ? `${Math.abs(daysAway)}d overdue` : daysAway === 0 ? 'today' : `in ${daysAway}d`}
                      </div>
                    </div>
                    {/* HUF + daysAway — desktop only */}
                    <div className="hidden sm:block text-right">
                      {hufEquivalent === null && <div className="text-[11.5px] text-warning-ink">No FX rate</div>}
                      {rule.currency !== anchorCurrency && hufEquivalent !== null && (
                        <div className="text-[11.5px] text-muted-foreground tabular">
                          ≈ {fmtAnchor(hufEquivalent, anchorCurrency)}
                        </div>
                      )}
                      <div className={`text-[10.5px] ${daysAway < 0 ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                        {daysAway < 0 ? `${Math.abs(daysAway)}d overdue` : daysAway === 0 ? 'today' : `in ${daysAway}d`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
        {filtered.length === 0 && (
          <Empty
            icon={CalendarIcon}
            title="No upcoming renewals"
            body={`Nothing due in the next ${horizon} days.`}
          />
        )}
      </div>
    </div>
  )
}
