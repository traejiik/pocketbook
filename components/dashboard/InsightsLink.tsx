import { ChevronRight, Sparkles } from 'lucide-react'
import { PageLink } from '@/components/shell/PageLink'
import { cn } from '@/lib/utils'

/** `last` is the last day the newest note covers, as UTC midnight. */
export function InsightsLink({ last, className }: { last: Date | null; className?: string }) {
  const day = last?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })
  return (
    <PageLink
      href="/insights"
      className={cn('calm-card flex min-h-[72px] items-center gap-2.5 px-5 py-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 md:px-6', className)}
    >
      <Sparkles className="size-[18px] shrink-0 text-primary" aria-hidden="true" />
      <h2 className="text-[15px] font-semibold tracking-[-0.015em]">Insights</h2>
      <span className="ml-auto text-[12px] text-muted-foreground">{day ? `Last one ${day}` : 'None yet'}</span>
      <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
    </PageLink>
  )
}
