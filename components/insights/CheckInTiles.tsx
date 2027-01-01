'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Clock, Equal, FileText } from 'lucide-react'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { initials } from '@/lib/colors'
import { longDay, shortDay, tileOf, type InsightNote } from '@/lib/insights/view'
import { cn } from '@/lib/utils'

const TILE = 'flex h-[98px] w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-[26px] px-1 text-center md:h-[84px] md:flex-row md:justify-start md:gap-2.5 md:px-3 md:text-left wide:gap-3.5 wide:px-5'
const FACE = 'flex size-[34px]! shrink-0 items-center justify-center rounded-[11px] text-[13px] font-semibold md:size-[46px]! md:rounded-[14px]'
const DAY = 'block truncate text-[13px] leading-[18px] font-semibold md:text-[15px] md:leading-[21px]'
const LINE = 'tabular block truncate text-[11.5px] leading-4 tracking-[-0.02em] text-muted-foreground md:text-[13px] md:leading-[18px] wide:tracking-normal'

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
    // Four share the row, or five from 1241px. More slide sideways.
    <ul
      ref={row}
      aria-label={`Check-ins in ${month}`}
      className="-mx-5 mt-2.5 grid auto-cols-[minmax(calc((100%-24px)/4),1fr)] grid-flow-col gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:mt-3 md:auto-cols-[minmax(calc((100%-36px)/4),1fr)] wide:auto-cols-[minmax(calc((100%-48px)/5),1fr)] md:gap-3 md:px-0"
    >
      {notes.map((note) => {
        const tile = tileOf(note)
        const on = note.coversTo === chosen
        const color = tile.category && colors[tile.category.id]
        return (
          <li key={note.coversTo} className="min-w-0">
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
              <span className="w-full min-w-0 md:w-auto">
                <b className={DAY}>{tile.day}</b>
                <small className={cn(LINE, 'wide:hidden')}>{tile.short}</small>
                {/* A long name gives way, never its amount. */}
                <small className={cn(LINE, 'max-wide:hidden', tile.category && 'flex gap-1')}>
                  {tile.category ? <><span className="truncate">{tile.category.name}</span><span className="shrink-0">{tile.category.change}</span></> : tile.line}
                </small>
              </span>
            </button>
          </li>
        )
      })}
      {next && (
        <li className={cn(TILE, 'bg-card/45 text-muted-foreground')}>
          <Face className="bg-foreground/6"><Clock className="size-[18px]" /></Face>
          <span className="w-full min-w-0 md:w-auto">
            <b className={DAY}>{shortDay(next)}</b>
            <small className={cn(LINE, 'wide:hidden')}>Next</small>
            <small className={cn(LINE, 'max-wide:hidden')}>Next check-in</small>
          </span>
        </li>
      )}
    </ul>
  )
}

/** In place of a category's letters in its colour. */
function Face({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn(FACE, className)} aria-hidden="true">{children}</span>
}
