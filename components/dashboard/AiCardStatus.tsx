import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const TEXT = 'text-[12.5px] text-muted-foreground mt-2.5 md:mt-0 lg:mt-3 leading-relaxed flex-1 min-w-0'
const BUTTON = 'mt-4 md:mt-0 lg:mt-4 w-full md:w-auto md:px-5 lg:w-full lg:px-0 md:shrink-0 h-11 md:h-10 lg:h-9 rounded-[12px] lg:rounded-[10px]'
const LINK = 'inline-flex items-center justify-center gap-2 font-medium text-[13px] lg:text-[12px] motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

interface AiCardStatusProps {
  /** Started by the page, awaited only here: an Ollama host that is off takes 3s to give up. */
  reachable: Promise<boolean>
  insightCount: number
  lastInsightDate: string | null
}

/** The body and button of the dashboard's AI card. Render it inside `<Suspense>`. */
export async function AiCardStatus({ reachable, insightCount, lastInsightDate }: AiCardStatusProps) {
  if (!(await reachable)) {
    return (
      <>
        <div className={cn(TEXT, 'line-clamp-2 lg:line-clamp-none')}>
          The Ollama endpoint is unreachable. Configure it in Settings to start generating insights.
        </div>
        <Link href="/settings/ai-insights" className={cn(BUTTON, LINK, 'border border-border hover:bg-accent')}>
          Configure Ollama
        </Link>
      </>
    )
  }

  return (
    <>
      <div className={cn(TEXT, 'line-clamp-2 lg:line-clamp-none')}>
        {insightCount > 0
          ? `${insightCount} insight${insightCount === 1 ? '' : 's'} generated so far${lastInsightDate ? ` · last on ${lastInsightDate}` : ''}. Generate fresh commentary on where the money went.`
          : 'No insights generated yet. Generate fresh commentary on where the money went.'}
      </div>
      <Link href="/insights" className={cn(BUTTON, LINK, 'bg-secondary/90 hover:bg-secondary text-foreground')}>
        Generate <ArrowRight className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
      </Link>
    </>
  )
}

/** Two text lines and the button, in the sizes the answer will have. */
export function AiCardStatusSkeleton() {
  return (
    <>
      <div className={TEXT} aria-hidden="true">
        <div className="flex h-[1.625em] items-center"><Skeleton className="h-3 w-[94%]" /></div>
        <div className="flex h-[1.625em] items-center"><Skeleton className="h-3 w-[62%]" /></div>
      </div>
      <Skeleton aria-hidden="true" className={cn(BUTTON, 'md:w-[118px]')} />
    </>
  )
}
