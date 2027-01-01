import { DASHBOARD_ROW, DashboardEmpty, DashboardSection } from '@/components/dashboard/DashboardSection'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { ReviewDot } from '@/components/transactions/ReviewBar'
import { paidAmountText } from '@/components/transactions/rows'
import type { getRecentTransactions } from '@/lib/aggregations'
import { fmtDate } from '@/lib/format'
import { originalOf } from '@/lib/foreign-currencies'
import { isSavingsType, typeGlyph } from '@/lib/transactions/type'
import { cn } from '@/lib/utils'

type Recent = Awaited<ReturnType<typeof getRecentTransactions>>

export function RecentCard({ transactions, className }: { transactions: Recent; className?: string }) {
  return (
    <DashboardSection title="Recent activity" sub="Latest transactions" href="/transactions" link="View all" className={className}>
      {transactions.length === 0 ? <DashboardEmpty>No transactions yet</DashboardEmpty> : (
        <ul className="mt-3 grid gap-2">
          {transactions.map((t, i) => (
            <li key={t.id} className={cn(DASHBOARD_ROW, i >= 4 && 'hidden md:flex')}>
              <CategoryAvatar name={t.category.name} color={t.category.color} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  {t.needsReview && <ReviewDot />}
                  <span className="truncate text-[13.5px] font-medium leading-normal">{t.description}</span>
                  {t.needsReview && <span className="sr-only">, needs review</span>}
                </div>
                <div className="truncate text-[12px] leading-normal text-muted-foreground">
                  {t.category.name} · {fmtDate(t.date.toISOString().slice(0, 10), { short: true })}
                </div>
              </div>
              <div
                className={cn(
                  'tabular shrink-0 text-[13.5px] font-medium',
                  t.type === 'INCOME' ? 'text-income' : isSavingsType(t.type) ? 'text-savings' : 'text-foreground',
                )}
              >
                {typeGlyph(t.type)}
                {paidAmountText({ amount: Number(t.amount), currency: t.currency, original: originalOf(t) })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  )
}
