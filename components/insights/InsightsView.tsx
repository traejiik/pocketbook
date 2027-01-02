'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, RefreshCw, Settings, Sparkles } from 'lucide-react'
import { CheckInTiles } from '@/components/insights/CheckInTiles'
import { ModelTag } from '@/components/insights/ModelTag'
import { NoteCards } from '@/components/insights/NoteCards'
import { Problem } from '@/components/insights/Problem'
import { PageLink } from '@/components/shell/PageLink'
import { Button, buttonVariants } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { MonthPicker } from '@/components/ui/month-picker'
import { nextCheckIn, type NotesPerMonth } from '@/lib/checkpoints'
import { shiftMonthKey } from '@/lib/format'
import { useInsightStream } from '@/lib/hooks/use-insight-stream'
import { longDay, monthLimits, openingMonth, type InsightNote } from '@/lib/insights/view'
import { monthTitle } from '@/lib/transactions/ledger'
import { cn } from '@/lib/utils'
import { setInsightFeedback } from '@/server-actions/insights'
import { notify } from '@/lib/ui-notify'

/**
 * A month's check-ins: the chosen note as cards and a tile for each. A new note is shown
 * as it is written. Saved ones stay a tap away, and it goes on when the month is changed.
 */
export function InsightsView({ notes: loaded, colors, firstMonth, latestDataMonth, today, perMonth, model }: {
  /** Newest first. */
  notes: InsightNote[]
  /** Category colours by id. */
  colors: Record<string, string>
  /** Months with transactions, `YYYY-MM`. Null when there are none. */
  firstMonth: string | null
  latestDataMonth: string | null
  /** `YYYY-MM-DD`, from the server. */
  today: string
  perMonth: NotesPerMonth
  model: string
}) {
  const router = useRouter()

  // Changed here first, and replaced by what the server sends after.
  const [notes, setNotes] = useState(loaded)
  const [lastLoaded, setLastLoaded] = useState(loaded)
  if (loaded !== lastLoaded) {
    setLastLoaded(loaded)
    setNotes(loaded)
  }

  const [month, setMonth] = useState(() => openingMonth(loaded, latestDataMonth, today))
  /** The day of the tile last pressed. Null for the newest, or the one being written. */
  const [picked, setPicked] = useState<string | null>(null)

  const { writing, busy, problem, write, clearProblem } = useInsightStream((note) => {
    setNotes((all) => [note, ...all.filter((n) => n.coversTo !== note.coversTo)])
    setPicked((day) => (day?.startsWith(note.month) ? null : day))
    // A stream cannot revalidate, so drop the pages remembered from before the note
    // (`staleTimes`), or coming straight back here would show it missing.
    router.refresh()
  })

  const limits = monthLimits(notes, firstMonth, today)
  const title = monthTitle(month, today)
  const here = writing?.month === month ? writing : null
  const saved = notes.filter((n) => n.month === month && n.coversTo !== here?.coversTo)
  const tiles = [...saved, ...(here ? [here] : [])].sort((a, b) => a.coversTo.localeCompare(b.coversTo))
  const chosen = tiles.find((n) => n.coversTo === picked) ?? here ?? tiles.at(-1)
  const note = saved.find((n) => n.coversTo === chosen?.coversTo)
  const next = month === today.slice(0, 7) ? nextCheckIn(today, perMonth, tiles.map((n) => n.coversTo)) : null

  function show(key: string) {
    setMonth(key)
    setPicked(null)
  }

  function start() {
    setPicked(null)
    write(month)
  }

  async function say(to: InsightNote, feedback: InsightNote['feedback']) {
    const put = (value: InsightNote['feedback']) => setNotes((all) => all.map((n) => (n.id === to.id ? { ...n, feedback: value } : n)))
    put(feedback)
    try {
      await setInsightFeedback(to.id, feedback)
    } catch {
      put(to.feedback)
      notify.error('Feedback not saved', { detail: 'Try again.' })
    }
  }

  const waiting = { 'aria-busy': busy, 'aria-disabled': busy, className: cn('transition-opacity', busy && 'cursor-default opacity-45') }

  return (
    <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <div className="mb-3.5 flex items-center justify-between gap-3 md:mb-5 md:gap-4">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-1 md:w-[314px] md:flex-none md:gap-2 wide:w-[400px] wide:gap-3.5">
          <Button variant="surface" size="icon" aria-label="Previous month" disabled={month <= limits.first} onClick={() => show(shiftMonthKey(month, -1))}><ChevronLeft className="size-5" /></Button>
          <h2 className="min-w-0 text-center text-[clamp(17px,5.6vw,24px)] leading-[1.1] font-medium tracking-[-0.045em] wide:text-[34px]" aria-live="polite"><MonthPicker title={title} phoneTitle={title.replace(/^(\w{3})\w*/, '$1')} month={month} first={limits.first} last={limits.last} onPick={show} /></h2>
          <Button variant="surface" size="icon" aria-label="Next month" disabled={month >= limits.last} onClick={() => show(shiftMonthKey(month, 1))}><ChevronRight className="size-5" /></Button>
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-2 md:shrink">
          <ModelTag model={model} className="mr-1.5 max-md:hidden" />
          {chosen && (
            <>
              <Button variant="surface" size="icon" aria-label="Regenerate" onClick={start} {...waiting} className={cn(waiting.className, 'md:hidden')}><RefreshCw className="size-[17px]" /></Button>
              <Button variant="surface" icon={RefreshCw} onClick={start} {...waiting} className={cn(waiting.className, 'max-md:hidden')}>Regenerate</Button>
            </>
          )}
          <PageLink href="/settings/insights" aria-label="Insights settings" className={buttonVariants({ variant: 'surface', size: 'icon' })}>
            <Settings className="size-[19px]" />
          </PageLink>
        </div>
      </div>

      {problem && <Problem kind={problem} onLook={() => { clearProblem(); router.refresh() }} />}

      {chosen ? (
        <>
          <NoteCards
            note={note
              ? { coversTo: note.coversTo, facts: note.facts, texts: note.content.split('\n\n').filter(Boolean), writing: false }
              : { ...here!, writing: true }}
            colors={colors}
            feedback={note?.feedback ?? null}
            onFeedback={(feedback) => note && say(note, feedback)}
          />
          {(tiles.length > 1 || chosen.facts || next) && (
            <CheckInTiles month={title} notes={tiles} chosen={chosen.coversTo} next={next} colors={colors} onPick={setPicked} />
          )}
        </>
      ) : (
        <div className="calm-card">
          <Empty
            icon={Sparkles}
            title={`No notes for ${title} yet`}
            body={next ? `The next one covers up to ${longDay(next)}.` : undefined}
            action={<Button onClick={start} {...waiting}>Write a note</Button>}
          />
        </div>
      )}
    </div>
  )
}
