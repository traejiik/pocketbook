import type { ReactNode } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { AdvicePicture } from '@/components/insights/AdvicePicture'
import { NoteText } from '@/components/insights/NoteText'
import { Skeleton } from '@/components/ui/skeleton'
import type { InsightFacts } from '@/lib/insights/facts'
import { periodFor } from '@/lib/insights/period'
import { adviceOf, afterPress, barsOf, biggestOf, colorOf, type InsightNote } from '@/lib/insights/view'
import { cn } from '@/lib/utils'

/** A note on screen, saved or still being written. */
export type ShownNote = {
  coversTo: string
  facts: InsightFacts | null
  /** While it is written, one for each text started, and the last one is growing. */
  texts: string[]
  writing: boolean
}

type Props = {
  note: ShownNote
  /** By category id, as they are now. */
  colors: Record<string, string>
  feedback: InsightNote['feedback']
  onFeedback: (feedback: InsightNote['feedback']) => void
}

const CARD = 'grid w-[318px] shrink-0 snap-start gap-3.5 rounded-[26px] p-5 max-md:min-h-[496px] max-md:grid-rows-[20px_212px_1fr] md:w-auto md:gap-4 md:px-6 md:py-[22px] md:max-wide:min-h-[478px] md:max-wide:grid-rows-[20px_206px_1fr] wide:min-h-[564px] wide:grid-rows-[20px_276px_1fr]'
/** From 768 to 1240px the first card is a row of its own, its picture beside its text. */
const FIRST = 'bg-tile text-tile-foreground md:max-wide:col-span-2 md:max-wide:min-h-[300px] md:max-wide:grid-cols-2 md:max-wide:grid-rows-[20px_220px] md:max-wide:gap-x-9'
const HEADING = 'truncate text-sm leading-5 font-medium'
const TEXT = 'motion-text text-pretty text-[15.5px] leading-6 [overflow-wrap:anywhere] md:text-[16.5px] md:leading-[26px]'

/**
 * A note: what moved, what was behind it, and what to do. The figures are the ones saved
 * with it, so they are there before its first word. A note without them is plain text.
 */
export function NoteCards(props: Props) {
  const { note, colors, feedback, onFeedback } = props
  const { facts, texts, writing, coversTo } = note
  if (!facts || (!writing && texts.length !== 3)) return <PlainNote {...props} />

  const period = periodFor(coversTo)
  const bars = barsOf(facts, period)
  const biggest = biggestOf(facts, period)
  const advice = adviceOf(facts)
  const color = colorOf(colors, biggest.categoryId)

  const text = (card: number, className?: string) => texts[card]
    ? <p key={`text ${coversTo}`} className={cn(TEXT, className)}><NoteText text={texts[card]} facts={facts} colors={colors} /></p>
    : <Waiting className={className} />

  return (
    // It slides on phones, and the arrow keys move it once it has focus.
    <ol
      tabIndex={0}
      aria-label={`Insight for ${period.title}`}
      aria-busy={writing}
      className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:mx-0 md:grid md:grid-cols-2 md:gap-3 md:overflow-visible md:rounded-[26px] md:px-0 md:focus-visible:outline-offset-2 wide:grid-cols-3"
    >
      <li className={cn(CARD, FIRST)}>
        <h3 className={cn(HEADING, 'md:max-wide:col-span-2')}>{facts.headline ? 'Biggest Mover' : 'Nothing moved much'}</h3>
        <div
          role="img"
          aria-label={`${bars.label}, ${bars.from.short} ${bars.from.text}, ${bars.to.short} ${bars.to.text}`}
          className="grid min-h-0 min-w-0 grid-cols-2 gap-3"
        >
          {[bars.from, bars.to].map((bar, i) => (
            <span key={i} className="flex min-h-0 min-w-0 flex-col gap-2" aria-hidden="true">
              <span className="flex min-h-0 flex-1 flex-col justify-end gap-2">
                <b className="tabular truncate text-[15px] leading-5 font-semibold">{bar.text}</b>
                {/* The figure stands on its bar, so the bar gets what the figure leaves. */}
                <i
                  className={cn('block shrink-0 rounded-2xl bg-current transition-[height] duration-400 ease-out', i === 0 && 'opacity-[.42]')}
                  style={{ height: `calc((100% - 28px) * ${bar.height / 100})` }}
                />
              </span>
              <small className="tabular truncate text-[13px] leading-[18px]">{bar.short}</small>
            </span>
          ))}
        </div>
        {text(0, 'md:max-wide:self-end')}
      </li>

      <li className={cn('calm-card', CARD)}>
        <h3 className={HEADING}>{biggest.heading}</h3>
        <div className="grid min-h-0 min-w-0 content-end gap-3.5">
          <span key={coversTo} className="motion-text min-w-0">
            <b className="line-clamp-2 text-[17px] leading-6 font-medium [overflow-wrap:anywhere]">{biggest.name}</b>
            <em className={cn(
              'tabular block font-semibold tracking-[-0.05em] whitespace-nowrap not-italic',
              biggest.amount.length > 10 ? 'text-[34px] leading-[46px]' : 'text-[38px] leading-[46px] md:text-[44px] md:leading-[54px]',
            )}>{biggest.amount}</em>
          </span>
          <span className="block h-[52px] overflow-hidden rounded-2xl bg-foreground/9 md:h-[84px] md:rounded-[20px]" aria-hidden="true">
            <i className="block h-full rounded-2xl transition-[width,background-color] duration-400 ease-out" style={{ width: `${biggest.share}%`, background: color }} />
          </span>
          <small className="tabular truncate text-[13px] leading-[18px] text-muted-foreground">{biggest.of}</small>
        </div>
        {text(1)}
      </li>

      <li className={cn('calm-card', CARD, 'max-md:grid-rows-[20px_212px_1fr_44px] md:max-wide:grid-rows-[20px_206px_1fr_44px] wide:grid-rows-[20px_276px_1fr_44px]')}>
        <h3 className={HEADING}>Recommended Actions</h3>
        <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] gap-3.5 wide:gap-[18px]">
          <AdvicePicture picture={advice.picture} color={advice.categoryId && colorOf(colors, advice.categoryId)} day={advice.day} />
          <strong key={coversTo} className="motion-text line-clamp-3 text-[30px] leading-[34px] font-semibold tracking-[-0.05em] text-balance [overflow-wrap:anywhere] md:text-[32px] md:leading-9 wide:text-[36px] wide:leading-10">{advice.title}</strong>
        </div>
        {text(2)}
        {!writing && <Feedback feedback={feedback} onFeedback={onFeedback} />}
      </li>
    </ol>
  )
}

function PlainNote({ note, colors, feedback, onFeedback }: Props) {
  const texts = note.texts.filter(Boolean).flatMap((t) => t.split('\n\n')).filter(Boolean)
  return (
    <article
      aria-label={`Insight for ${periodFor(note.coversTo).title}`}
      aria-busy={note.writing}
      className="calm-card flex flex-col justify-between gap-8 p-[22px] max-md:min-h-[420px] md:min-h-[480px] md:px-10 md:pt-[34px] md:pb-7"
    >
      {texts.length > 0 ? (
        <div key={note.coversTo} className="motion-text max-w-[900px] space-y-[0.8em] text-[19px] leading-[29px] tracking-[-0.02em] text-pretty [overflow-wrap:anywhere] md:text-[23px] md:leading-[35px] wide:text-[26px] wide:leading-[39px]">
          {texts.map((t, i) => <p key={i}><NoteText text={t} facts={note.facts} colors={colors} /></p>)}
        </div>
      ) : <Waiting className="max-w-[900px]" />}
      {!note.writing && <Feedback feedback={feedback} onFeedback={onFeedback} className="self-end" />}
    </article>
  )
}

/** Where a text will be, until its first word. */
function Waiting({ className }: { className?: string }) {
  return (
    <span data-slot="waiting" aria-hidden="true" className={cn('grid w-full content-start gap-3 pt-1.5', className)}>
      {['100%', '92%', '96%', '58%'].map((width) => <Skeleton key={width} className="h-[13px] rounded-[7px] bg-current/16" style={{ width }} />)}
    </span>
  )
}

function Feedback({ feedback, onFeedback, className }: Pick<Props, 'feedback' | 'onFeedback'> & { className?: string }) {
  const button = (value: 'helpful' | 'not-useful', label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={feedback === value}
      onClick={() => onFeedback(afterPress(feedback, value))}
      className="flex size-11 items-center justify-center rounded-full bg-foreground/6 transition-colors hover:bg-foreground/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 aria-pressed:bg-foreground aria-pressed:text-background"
    >
      {icon}
    </button>
  )
  return (
    <div className={cn('flex items-center gap-1.5 self-end text-[13px] text-muted-foreground', className)}>
      <span className="mr-1.5" aria-live="polite">{feedback ? 'Feedback saved' : 'Was this useful?'}</span>
      <span className="flex gap-1.5 text-foreground">
        {button('helpful', 'Helpful', <ThumbsUp className="size-[18px]" aria-hidden="true" />)}
        {button('not-useful', 'Not useful', <ThumbsDown className="size-[18px]" aria-hidden="true" />)}
      </span>
    </div>
  )
}
