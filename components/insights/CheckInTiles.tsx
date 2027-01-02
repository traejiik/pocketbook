'use client'

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Clock, Equal, FileText } from 'lucide-react'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { initials } from '@/lib/colors'
import { longDay, shortDay, tileOf, type InsightNote } from '@/lib/insights/view'
import { cn } from '@/lib/utils'

const TILE = 'flex h-[72px] w-full min-w-0 items-center gap-3 rounded-[26px] px-4 text-left wide:gap-2.5 wide:px-3'
const FACE = 'flex size-10! shrink-0 items-center justify-center rounded-[13px] text-[13px] font-semibold'
const DAY = 'block truncate text-[14.5px] leading-5 font-semibold'
const LINE = 'tabular block truncate text-[13px] leading-[18px] tracking-[-0.02em] text-muted-foreground'

/** Where a tile stands below 1241px. In the list itself they are oldest first. */
const PLACE = 'min-w-0 max-wide:order-(--place)'
const place = (n: number) => ({ '--place': n }) as CSSProperties

/** A month's check-ins, oldest first, and when the next one comes. */
export function CheckInTiles({ month, notes, chosen, next, colors, onPick }: {
  /** Its name. */
  month: string
  notes: Pick<InsightNote, 'coversTo' | 'facts'>[]
  chosen: string
  /** The day it covers up to, or null. */
  next: string | null
  colors: Record<string, string>
  onPick: (coversTo: string) => void
}) {
  const row = useRef<HTMLUListElement>(null)

  // Keeps the chosen tile in view. `scrollIntoView` would move the page too.
  useEffect(() => {
    const list = row.current
    const tile = list?.querySelector('[aria-pressed="true"]')
    if (!list || !tile) return
    const [a, b] = [list.getBoundingClientRect(), tile.getBoundingClientRect()]
    if (b.left < a.left || b.right > a.right) list.scrollLeft += b.left - a.left - (a.width - b.width) / 2
  }, [chosen, notes.length])

  return (
    // Newest first, one to a row on phones and two on tablets, as wide as a card. From 1241px
    // one row, oldest first, each half as wide as a card, and more slide sideways.
    <ul
      ref={row}
      aria-label={`Check-ins in ${month}`}
      className="mt-2.5 grid gap-2.5 md:mt-3 md:grid-cols-2 md:gap-3 wide:auto-cols-[calc((100%-60px)/6)] wide:grid-flow-col wide:grid-cols-none wide:overflow-x-auto wide:[scrollbar-width:none]"
    >
      {notes.map((note, i) => {
        const tile = tileOf(note)
        const on = note.coversTo === chosen
        const color = tile.category && colors[tile.category.id]
        return (
          <li key={note.coversTo} className={PLACE} style={place(notes.length - i)}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={`Check-in on ${longDay(note.coversTo)}, ${tile.category ? tile.line : tile.line.toLowerCase()}`}
              onClick={() => onPick(note.coversTo)}
              className={cn(TILE, 'bg-card outline-2 -outline-offset-2 outline-transparent transition-[outline-color,background-color] hover:bg-accent focus-visible:outline-ring/60', on && 'outline-foreground')}
            >
              {color && tile.category
                ? <CategoryAvatar name={tile.category.name} color={color} solid className={FACE} />
                : (
                  <Face className="bg-foreground/12">
                    {tile.category ? initials(tile.category.name) : note.facts ? <Equal className="size-[18px]" /> : <FileText className="size-[18px]" />}
                  </Face>
                )}
              <span className="min-w-0">
                <Day day={note.coversTo} />
                <Line long={tile.line} short={tile.short} />
              </span>
            </button>
          </li>
        )
      })}
      {next && (
        <li className={cn(TILE, PLACE, 'bg-card/45 text-muted-foreground')} style={place(notes.length + 1)}>
          <Face className="bg-foreground/6"><Clock className="size-[18px]" /></Face>
          <span className="min-w-0">
            <Day day={next} />
            <Line long="Next check-in" short="Next" />
          </span>
        </li>
      )}
    </ul>
  )
}

/** The month in full where the longest one fits. */
function Day({ day }: { day: string }) {
  return (
    <b className={DAY}>
      <span className="wide:max-[1399px]:hidden">{longDay(day)}</span>
      <span className="max-wide:hidden min-[1400px]:hidden">{shortDay(day)}</span>
    </b>
  )
}

/** A whole card's width has room for the category's name too. */
function Line({ long, short }: { long: string; short: string }) {
  return (
    <small className={LINE}>
      <span className="wide:hidden">{long}</span>
      <span className="max-wide:hidden">{short}</span>
    </small>
  )
}

/** In place of a category's letters in its colour. */
function Face({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn(FACE, className)} aria-hidden="true">{children}</span>
}
