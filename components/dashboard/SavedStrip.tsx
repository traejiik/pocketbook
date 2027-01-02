import { PiggyBank } from 'lucide-react'
import { PageLink } from '@/components/shell/PageLink'
import { fmtAnchor } from '@/lib/format'
import type { SavingsSummary } from '@/lib/savings/summary'
import { cn } from '@/lib/utils'

/** All-time savings in one line: the total and how the pots share it. Jars are in neither. */
export function SavedStrip({ savings, anchor, className }: { savings: SavingsSummary; anchor: string; className?: string }) {
  const parts = savings.pots.filter((p) => p.includeInSavings && p.share > 0)
  return (
    <PageLink
      href="/savings"
      className={cn('calm-card flex min-h-[72px] flex-wrap items-center gap-3.5 px-5 py-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 md:flex-nowrap md:px-6', className)}
    >
      <PiggyBank className="size-5 shrink-0 text-savings" aria-hidden="true" />
      <h2 className="text-[15px] font-semibold tracking-[-0.015em] whitespace-nowrap">Total saved</h2>
      <span className="tabular text-[22px] font-medium leading-[1.3] tracking-[-0.03em] whitespace-nowrap max-md:ml-auto">
        {fmtAnchor(savings.total, anchor)}
      </span>
      {parts.length === 0 ? <span className="h-2.5 flex-1 rounded-full bg-secondary max-md:basis-full" aria-hidden="true" /> : (
        <span
          role="img"
          aria-label={parts.map((p) => `${p.name} ${p.share}%`).join(', ')}
          className="flex h-2.5 min-w-[60px] flex-1 gap-[3px] max-md:basis-full"
        >
          {parts.map((p) => <i key={p.id} className="min-w-1 rounded-full" style={{ flex: p.share, background: p.color }} />)}
        </span>
      )}
    </PageLink>
  )
}
