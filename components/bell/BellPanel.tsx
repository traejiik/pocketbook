'use client'

import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Bell, CalendarDays, Check, ChevronDown, RotateCcw, Trash2 } from 'lucide-react'
import { MARK, NoticeAmount, NoticeMark, NoticeTitle } from '@/components/bell/notice-parts'
import { QuestionAnswers } from '@/components/bell/QuestionAnswers'
import { useRowSlide } from '@/components/bell/use-row-slide'
import { useNotifications } from '@/components/providers/notifications-context'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { QuestionPanel } from '@/components/ui/question-panel'
import type { ListItem } from '@/lib/bell/list'
import { noticeTitle, whenText } from '@/lib/bell/text'
import { plural } from '@/lib/format'
import { SOON_DAYS } from '@/lib/recurring/countdown'
import { cn } from '@/lib/utils'

const LINE = 'block text-[12.5px] leading-[18px] text-notice-ink'
const ROW = 'flex min-h-16 flex-wrap items-center gap-x-3 px-5 py-3'

/**
 * Everything under the title: new ones, then Read, closed. The frame around it sets
 * `--row`, the colour it is drawn on, and `--row-on`, that of a row pointed at.
 */
export function BellPanel({ startOpen = false }: { startOpen?: boolean }) {
  const { list: { items, readCount }, dueCount, setRead, deleteOne, deleteRead, showOlder } = useNotifications()
  const [readOpen, setReadOpen] = useState(startOpen)
  const [asking, setAsking] = useState(false)
  const [slid, setSlid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const askButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  const now = new Date()

  const fresh = items.filter((item) => !item.read)
  const read = items.filter((item) => item.read)

  /** The row goes, so the focus moves on: to the same button one row down, else one up, else the panel. */
  function leave(from: HTMLButtonElement, change: () => void) {
    setSlid(null)
    const rows = [...(box.current?.querySelectorAll('[data-row]') ?? [])]
    const at = rows.indexOf(from.closest('[data-row]')!)
    const next = rows[at + 1] ?? rows[at - 1]
    // Before the row goes: once the focused button is gone, the focus is the library's to place.
    if (from === document.activeElement) (next?.querySelector<HTMLElement>(`[data-act="${from.dataset.act}"]`) ?? box.current)?.focus()
    change()
  }

  const stopAsking = () => {
    flushSync(() => {
      setAsking(false)
      setProblem(null)
    })
    ;(askButton.current ?? box.current)?.focus()
  }

  async function deleteAll() {
    setBusy(true)
    setProblem(null)
    const error = await deleteRead()
    setBusy(false)
    if (error) setProblem(error)
    else stopAsking()
  }

  async function older() {
    if (busy) return
    setBusy(true)
    setProblem(await showOlder())
    setBusy(false)
  }

  const row = (item: ListItem) => (
    <Row
      key={item.id}
      item={item}
      time={whenText(item.at, now)}
      slid={slid === item.id}
      onSlide={(open) => setSlid(open ? item.id : null)}
      onMark={(from) => leave(from, () => setRead([item.id], !item.read))}
      onDelete={(from) => leave(from, () => deleteOne(item.id))}
    />
  )

  return (
    <div ref={box} tabIndex={-1} className="min-h-0 overflow-y-auto overscroll-contain outline-none max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)] md:pb-2">
      {fresh.length + dueCount > 0 && (
        <ul aria-label="New">
          {fresh.map(row)}
          {dueCount > 0 && (
            <li className={ROW}>
              <span aria-hidden className={cn(MARK, 'bg-warning/18 text-warning-ink')}><CalendarDays className="size-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{plural(dueCount, 'recurring payment')}</span>
                <span className={LINE}>Due in the next {SOON_DAYS} days</span>
              </span>
              <span className={LINE}>Today</span>
            </li>
          )}
        </ul>
      )}
      {fresh.length + dueCount === 0 && readCount > 0 && <p className="px-5 pt-3.5 pb-4 text-[13.5px] leading-5 text-notice-ink">Nothing new</p>}
      {fresh.length + dueCount + readCount === 0 && (
        <div className="flex flex-col items-center px-8 pt-6 pb-8 text-center max-md:pt-[10dvh]">
          <span aria-hidden className={cn(MARK, 'bg-muted-foreground/18 text-notice-ink')}><Bell className="size-[18px]" /></span>
          <p className="mt-3.5 text-sm font-medium">No notifications</p>
          <p className="mt-1 max-w-[280px] text-[13px] leading-[19px] text-pretty text-notice-ink">What you add or change, and anything that goes wrong, is kept here for 90 days.</p>
        </div>
      )}

      {readCount > 0 && (
        <>
          <div className="flex items-center justify-between px-3 pt-1">
            <button
              type="button"
              aria-expanded={readOpen}
              aria-controls={id}
              onClick={() => { setReadOpen(!readOpen); setAsking(false); setProblem(null) }}
              className="inline-flex h-11 items-center gap-2 rounded-full pr-3.5 pl-2 text-[13px] font-medium text-notice-ink transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ChevronDown aria-hidden className={cn('size-4 transition-transform motion-reduce:transition-none', !readOpen && '-rotate-90')} />
              Read · {readCount}
            </button>
            {readOpen && !asking && (
              <button
                ref={askButton}
                type="button"
                onClick={() => { setAsking(true); setSlid(null); setProblem(null) }}
                className="h-11 rounded-full px-2.5 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                Delete all
              </button>
            )}
          </div>
          {asking && (
            <div
              // Esc is the safe answer here. It must not also close the panel, which hears it
              // from React and from the document.
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.stopPropagation()
                event.nativeEvent.stopImmediatePropagation()
                if (!busy) stopAsking()
              }}
            >
              <QuestionPanel
                title={`Delete ${readCount === 1 ? 'the read notification' : `all ${readCount} read notifications`}?`}
                description={problem ?? 'New ones stay. This can’t be undone.'}
                keepLabel={readCount === 1 ? 'Keep it' : 'Keep them'}
                pending={busy}
                onKeep={stopAsking}
                onConfirm={deleteAll}
              />
            </div>
          )}
          {readOpen && (
            <div id={id} inert={asking} className={cn('transition-opacity', asking && 'opacity-32')}>
              <ul aria-label="Read">{read.map(row)}</ul>
              {readCount > read.length && (
                <div className="px-5 pt-1 pb-2">
                  <FormError className="pb-1 text-center">{asking ? null : problem}</FormError>
                  <Button type="button" variant="ghost" className="w-full text-notice-ink" aria-busy={busy} onClick={older}>Show older</Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * With a finger the row slides left off its two buttons. A mouse, a trackpad or the
 * keyboard brings them up over the amount instead.
 */
function Row({ item, time, slid, onSlide, onMark, onDelete }: {
  item: ListItem
  time: string
  slid: boolean
  onSlide: (open: boolean) => void
  onMark: (from: HTMLButtonElement) => void
  onDelete: (from: HTMLButtonElement) => void
}) {
  const slide = useRowSlide(slid, onSlide)
  // What points, and not how wide the window is: an iPad with a trackpad has both.
  const [pointed, setPointed] = useState(false)
  const title = noticeTitle(item)
  const flip = item.read ? 'Mark as new' : 'Mark as read'
  const action = 'flex size-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <li
      data-row
      data-pointed={pointed || undefined}
      data-base-ui-swipe-ignore=""
      onPointerEnter={(event) => setPointed(event.pointerType === 'mouse')}
      onPointerLeave={() => setPointed(false)}
      className="group/row relative overflow-hidden"
    >
      <div {...slide} className={cn(ROW, 'relative z-10 touch-pan-y bg-(--row) transition-transform duration-[220ms] ease-[cubic-bezier(.22,1,.36,1)] group-data-pointed/row:bg-(--row-on)')}>
        <NoticeMark notice={item} quiet={item.read} />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-sm font-medium"><NoticeTitle notice={item} /></span>
          <span className={LINE}>{item.detail ?? item.place}</span>
        </span>
        <span className="shrink-0 text-right group-data-pointed/row:opacity-0 group-has-[[data-act]:focus-visible]/row:opacity-0">
          <NoticeAmount notice={item} quiet={item.read} />
          <span className={cn(LINE, 'tabular whitespace-nowrap')}>{time}</span>
        </span>
        {item.kind === 'QUESTION' && <QuestionAnswers id={item.id} from="panel" className="mt-3" />}
      </div>
      <span className="absolute top-2.5 right-4 flex gap-2 group-data-pointed/row:z-20 group-data-pointed/row:bg-[linear-gradient(90deg,transparent,var(--row-on)_20px)] group-data-pointed/row:pl-7 has-focus-visible:z-20 has-focus-visible:bg-[linear-gradient(90deg,transparent,var(--row)_20px)] has-focus-visible:pl-7">
        <button
          type="button"
          data-act="mark"
          title={flip}
          aria-label={`${flip}: ${title}`}
          onClick={(event) => onMark(event.currentTarget)}
          className={cn(action, 'bg-question-button hover:bg-foreground/15')}
        >
          {item.read ? <RotateCcw className="size-[17px]" /> : <Check className="size-[18px]" />}
        </button>
        <button
          type="button"
          data-act="delete"
          title="Delete"
          aria-label={`Delete: ${title}`}
          onClick={(event) => onDelete(event.currentTarget)}
          className={cn(action, 'bg-destructive/16 text-destructive hover:bg-destructive/24')}
        >
          <Trash2 className="size-[17px]" />
        </button>
      </span>
    </li>
  )
}
