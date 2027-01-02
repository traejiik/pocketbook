import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Clock, RefreshCw, Settings } from 'lucide-react'
import { ModelTag } from '@/components/insights/ModelTag'
import { Line, ROW } from '@/components/placeholders/parts'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const CARD = 'grid w-[318px] shrink-0 snap-start gap-3.5 rounded-[26px] p-5 max-md:min-h-[496px] max-md:grid-rows-[20px_212px_1fr] md:w-auto md:gap-4 md:px-6 md:py-[22px] md:max-wide:min-h-[478px] md:max-wide:grid-rows-[20px_206px_1fr] wide:min-h-[564px] wide:grid-rows-[20px_276px_1fr]'
const FIRST = 'bg-tile text-tile-foreground md:max-wide:col-span-2 md:max-wide:min-h-[300px] md:max-wide:grid-cols-2 md:max-wide:grid-rows-[20px_220px] md:max-wide:gap-x-9'
const TILE = 'flex h-[72px] w-full min-w-0 items-center gap-3 rounded-[26px] px-4 text-left wide:gap-2.5 wide:px-3'
const FACE = 'flex size-10! shrink-0 items-center justify-center rounded-[13px]'

/** The month is a placeholder too: the page opens at the newest check-in, which early in a month is the last one's. */
export function InsightsPlaceholder({ model }: { model: string }) {
  return (
    <div className="mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <div className="mb-3.5 flex items-center justify-between gap-3 md:mb-5 md:gap-4">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-1 md:w-[314px] md:flex-none md:gap-2 wide:w-[400px] wide:gap-3.5">
          <Button variant="surface" size="icon"><ChevronLeft className="size-5" /></Button>
          <Skeleton className="h-5 w-28 rounded-lg wide:h-6 wide:w-40" />
          <Button variant="surface" size="icon"><ChevronRight className="size-5" /></Button>
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-2 md:shrink">
          <ModelTag model={model} className="mr-1.5 max-md:hidden" />
          <Button variant="surface" size="icon" className="md:hidden"><RefreshCw className="size-[17px]" /></Button>
          <Button variant="surface" icon={RefreshCw} className="max-md:hidden">Regenerate</Button>
          <Button variant="surface" size="icon"><Settings className="size-[19px]" /></Button>
        </div>
      </div>

      <ol className={cn('overflow-hidden', '-mx-5 flex gap-2.5 px-5 md:mx-0 md:grid md:grid-cols-2 md:gap-3 md:px-0 wide:grid-cols-3')}>
        <li className={cn(CARD, FIRST)}>
          <Line h={20} w={92} tone="ink" className="md:max-wide:col-span-2" />
          <span className="grid min-h-0 min-w-0 grid-cols-2 gap-3">
            {[52, 74].map((share) => (
              <span key={share} className="flex min-h-0 min-w-0 flex-col gap-2">
                <span className="flex min-h-0 flex-1 flex-col justify-end gap-2">
                  <Line h={20} w={88} tone="ink" />
                  <Skeleton tone="ink" className="shrink-0 rounded-2xl" style={{ height: `calc((100% - 28px) * ${share / 100})` }} />
                </span>
                <Line h={18} w={68} tone="ink" bar={10} />
              </span>
            ))}
          </span>
          <Text tone="ink" className="md:max-wide:self-end" />
        </li>
        <li className={cn('calm-card', CARD)}>
          <Line h={20} w={134} />
          <span className="grid min-h-0 min-w-0 content-end gap-3.5">
            <span><Line h={24} w={104} bar={13} /><Line h={46} w={172} bar={28} className="md:!h-[54px]" /></span>
            <Skeleton className="h-[52px] rounded-2xl md:h-[84px] md:rounded-[20px]" />
            <Line h={18} w={136} bar={10} />
          </span>
          <Text />
        </li>
        <li className={cn('calm-card', CARD, 'max-md:grid-rows-[20px_212px_1fr_44px] md:max-wide:grid-rows-[20px_206px_1fr_44px] wide:grid-rows-[20px_276px_1fr_44px]')}>
          <h3 className="truncate text-sm leading-5 font-medium">Recommended Actions</h3>
          <span className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] gap-3.5 wide:gap-[18px]">
            <Skeleton className="rounded-[20px]" />
            <Line h={36} w={214} bar={24} />
          </span>
          <Text />
        </li>
      </ol>

      <ul className="mt-2.5 grid gap-2.5 md:mt-3 md:grid-cols-2 md:gap-3 wide:auto-cols-[calc((100%-60px)/6)] wide:grid-flow-col wide:grid-cols-none wide:overflow-x-auto wide:[scrollbar-width:none]">
        {[0, 1].map((i) => (
          <li key={i} {...ROW} className={cn(TILE, 'bg-card')}>
            <Skeleton className={FACE} />
            <span className="flex min-w-0 flex-col"><Line h={20} w={54} /><Line h={18} w={72} bar={10} /></span>
          </li>
        ))}
        <li {...ROW} className={cn(TILE, 'bg-card/45 text-muted-foreground')}>
          <span className={cn(FACE, 'bg-foreground/6')}><Clock className="size-[18px]" /></span>
          <span className="flex min-w-0 flex-col">
            <Line h={20} w={54} />
            <small className="block truncate text-[13px] leading-[18px] tracking-[-0.02em] text-muted-foreground">
              Next<span className="wide:hidden"> check-in</span>
            </small>
          </span>
        </li>
      </ul>
    </div>
  )
}

/** Four lines, as a card waits for its first word while a note is written. */
function Text({ tone, className }: { tone?: 'ink'; className?: string }): ReactNode {
  return (
    <span className={cn('grid w-full content-start gap-3 pt-1.5', className)}>
      {['100%', '92%', '96%', '58%'].map((width) => <Skeleton key={width} tone={tone} className="h-[13px] rounded-[7px]" style={{ width }} />)}
    </span>
  )
}
