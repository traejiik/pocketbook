import { DASHBOARD_ROW, DashboardEmpty, DashboardSection } from '@/components/dashboard/DashboardSection'
import type { UpcomingRenewal } from '@/lib/aggregations'
import type { Currency } from '@/lib/fx'
import { fmtAnchor, fmtCur } from '@/lib/format'
import { summariseRenewalHorizon } from '@/lib/recurring/renewals'
import { cn } from '@/lib/utils'

const DAYS = 30

/** The next charges. The total is the Recurring page's 30-day one, repeats and installments included. */
export function UpcomingCard({ upcoming, anchor, className }: { upcoming: UpcomingRenewal[]; anchor: string; className?: string }) {
  const summary = summariseRenewalHorizon(
    upcoming.map((r) => ({ ...r, rule: { ...r.rule, nextDue: r.rule.nextDue.toISOString().slice(0, 10) } })),
    DAYS,
  )
  const known = summary.items.length === 0 || summary.items.some((r) => r.hufEquivalent !== null)
  const missing = known && summary.unconvertibleOccurrences > 0 ? ` · ${summary.unconvertibleOccurrences} without FX` : ''
  return (
    <DashboardSection
      title="Upcoming renewals"
      sub={`Next ${DAYS} days · ${known ? fmtAnchor(summary.total, anchor) : 'FX unavailable'}${missing}`}
      href="/recurring"
      link="View all"
      className={className}
    >
      {upcoming.length === 0 ? <DashboardEmpty>No renewals in the next {DAYS} days</DashboardEmpty> : (
        <ul className="mt-3 grid gap-2">
          {upcoming.slice(0, 5).map(({ rule, daysAway, hufEquivalent }, i) => (
            <li key={rule.id} className={cn(DASHBOARD_ROW, i >= 4 && 'hidden md:flex')}>
              <div className="flex size-9 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] bg-secondary leading-none">
                <span className="mono text-[10px] text-muted-foreground">
                  {rule.nextDue.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}
                </span>
                <span className="tabular text-[12.5px] font-semibold">{rule.nextDue.getUTCDate()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium leading-normal">{rule.name}</div>
                <div className="flex items-center gap-1.5 text-[12px] leading-normal text-muted-foreground">
                  <span className="size-1.5 shrink-0 rounded-full" style={{ background: rule.category.color }} title={rule.category.name} />
                  <span className="sr-only">{rule.category.name}, </span>
                  <span className="whitespace-nowrap">{daysAway === 0 ? 'today' : `in ${daysAway} day${daysAway === 1 ? '' : 's'}`}</span>
                  {rule.installmentTotal && (
                    <span className="renewal-badge mono tabular rounded-full px-1.5 py-px text-[10px] leading-none">
                      {rule.installmentPaid ?? 0}/{rule.installmentTotal}
                    </span>
                  )}
                </div>
              </div>
              <div className="tabular shrink-0 text-right text-[13.5px] leading-normal">
                {fmtCur(Number(rule.amount), rule.currency as Currency)}
                {rule.currency !== anchor && hufEquivalent !== null && (
                  <div className="text-[11.5px] leading-normal text-muted-foreground">≈ {fmtAnchor(hufEquivalent, anchor)}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  )
}
