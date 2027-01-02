'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { SheetQuestion, useDiscardGuard } from '@/components/ui/discard-guard'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { plural } from '@/lib/format'
import type { Block, ReviewItem, Tab } from '@/lib/import/review'
import { cn } from '@/lib/utils'
import { ReadyList, type RowDetail } from './ReadyList'
import { SkippedList } from './SkippedList'
import { SortList } from './SortList'
import type { ImportReview } from './useImportReview'

const BLOCK: Record<Block, string> = {
  in: 'bg-tile-foreground',
  off: 'bg-tile-foreground opacity-45',
  // A ring and not a border, which would make it wider than its neighbours.
  ask: 'ring-2 ring-inset ring-tile-foreground opacity-75',
  no: 'h-3! rounded-[6px]! bg-tile-foreground opacity-40',
}

/** How much of the file is ready, and the file itself as a row of blocks. */
export function ReviewTile({ ready, total, noun, blocks }: { ready: number; total: number; noun: string; blocks: Block[] }) {
  return (
    <div className="rounded-[26px] bg-tile px-[18px] pt-3.5 pb-[18px] text-tile-foreground">
      {total > 0 ? (
        <p className="flex items-baseline gap-2 text-sm leading-5">
          <b className="tabular text-[44px] leading-[52px] font-semibold tracking-[-.05em]">{ready}</b>
          of {plural(total, noun)} ready
        </p>
      ) : (
        <p className="text-[20px] leading-[52px] font-semibold tracking-[-.02em]">Nothing new in this file</p>
      )}
      <div aria-hidden className={cn('mt-2.5 flex h-[34px] items-end', blocks.length > 12 ? 'gap-[3px]' : 'gap-[5px]')}>
        {blocks.map((block, i) => <span key={i} className={cn('h-full max-w-[34px] flex-1 rounded-[9px]', blocks.length > 12 && 'rounded-[5px]', BLOCK[block])} />)}
      </div>
    </div>
  )
}

interface ImportReviewSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  filename: string
  review: ImportReview
  /** Above the list in Ready. */
  aboveReady?: ReactNode
  /** What else the import will do, said above its button on the tabs that do not show it. */
  also: (tab: Tab) => string | null
  detail: (item: ReviewItem) => RowDetail
  /** Something outside the rows was changed. */
  extraDirty?: boolean
}

/**
 * Reviewing an import before it is written: what needs an answer, what is ready and what
 * is skipped. It keeps one height from the bottom, so switching between the three does
 * not move the sheet.
 */
export function ImportReviewSheet({ open, onOpenChange, title, filename, review, aboveReady, also, detail, extraDirty = false }: ImportReviewSheetProps) {
  const bottom = useIsMobile('(max-width: 1024px)', true)
  const guard = useDiscardGuard({ open, isDirty: () => review.dirty || extraDirty, busy: review.busy, onClose: () => onOpenChange(false) })
  const { tab, asks, ready, ticked, total, noun } = review
  const note = also(tab)

  return (
    <Sheet open={open} onOpenChange={guard.onOpenChange}>
      <SheetContent side={bottom ? 'bottom' : 'right'} className="data-[side=bottom]:h-[86dvh]">
        <SheetHeader title={title} description={filename} />
        {/* On a phone held sideways the tile would leave no room for the list, so there
            the tile and the tabs scroll away with it. */}
        <div
          inert={!!guard.asking}
          className="transition-opacity inert:shrink-[99] inert:opacity-[.32] flex min-h-0 flex-1 flex-col [@media(max-height:560px)]:block [@media(max-height:560px)]:overflow-y-auto"
        >
          <div className="shrink-0 px-5 pt-1 group-data-[side=right]/sheet:px-6">
            <ReviewTile ready={ready.length} total={total} noun={noun} blocks={review.blocks} />
            <Segmented<Tab>
              size="lg"
              fullWidth
              label="Show"
              value={tab}
              onChange={review.setTab}
              className="mt-3 tabular"
              options={[
                { value: 'sort', label: `To sort ${asks.length}` },
                { value: 'ready', label: `Ready ${ready.length}` },
                { value: 'skipped', label: `Skipped ${review.skippedCount}` },
              ]}
            />
          </div>
          <div
            key={tab}
            inert={review.busy}
            className={cn(
              'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3.5 group-data-[side=right]/sheet:px-6 [@media(max-height:560px)]:overflow-visible',
              total > 0 ? 'pb-5' : 'pb-[calc(env(safe-area-inset-bottom)+1.25rem)]',
            )}
          >
            {tab === 'sort' && <SortList review={review} />}
            {tab === 'ready' && (
              <>
                {total > 0 && aboveReady}
                {ready.length > 0 ? (
                  <ReadyList
                    items={ready}
                    ticked={ticked.length}
                    choices={review.choices}
                    categories={review.categories}
                    detail={detail}
                    onChoices={review.setChoices}
                    onTickAll={review.tickAll}
                  />
                ) : (
                  <p className="pt-9 text-center text-[13.5px] text-muted-foreground">{total > 0 ? 'Nothing is ready yet. Start with To sort.' : 'There is nothing new to import.'}</p>
                )}
              </>
            )}
            {tab === 'skipped' && (review.skipped.length > 0
              ? <SkippedList groups={review.skipped} />
              : <p className="pt-9 text-center text-[13.5px] text-muted-foreground">Nothing was skipped.</p>)}
          </div>
          <p role="status" className="sr-only">{review.answered?.text}</p>
        </div>
        <SheetQuestion guard={guard}>
          {total > 0 && (
            <SheetFooter className="gap-0 border-t border-border/50 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] group-data-[side=right]/sheet:px-6">
              {review.error && <p role="alert" className="pb-2.5 text-[12.5px] leading-[18px] text-destructive">{review.error}</p>}
              {note && <p className="tabular pb-2.5 text-[12.5px] leading-[18px] text-muted-foreground">{note}</p>}
              <Button size="sheet" className="w-full" onClick={review.run} disabled={review.busy || ticked.length === 0}>
                {review.busy ? 'Importing' : `Import ${plural(ticked.length, noun)}`}
              </Button>
            </SheetFooter>
          )}
        </SheetQuestion>
      </SheetContent>
    </Sheet>
  )
}
