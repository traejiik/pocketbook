import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const TEXT = 'text-[12.5px] text-muted-foreground mt-2.5 md:mt-0 lg:mt-3 leading-relaxed flex-1 min-w-0'
const PLACE = 'mt-4 md:mt-0 lg:mt-4 w-full md:w-auto lg:w-full'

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
        <Link href="/settings/ai-insights" className={cn(buttonVariants({ variant: 'secondary' }), PLACE)}>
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
      <Link href="/insights" className={cn(buttonVariants({ variant: 'secondary' }), PLACE)}>
        Generate <ArrowRight />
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
      <Skeleton aria-hidden="true" className={cn(PLACE, 'h-11 rounded-full md:w-[122px]')} />
    </>
  )
}
