'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fmtAnchor, fmtSigned } from '@/lib/format'
import type { SavingsPot } from '@/lib/savings/summary'
import { fitPots } from '@/lib/savings/tiles'
import { cn } from '@/lib/utils'

const TILE = 'flex size-full flex-col px-[18px] py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 md:px-5 md:py-4'
const CHOSEN = 'outline-2 -outline-offset-2 outline-ring'
const NEW = 'flex items-center justify-center gap-2 rounded-[26px] border-[1.5px] border-dashed border-foreground/26 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
/** How many columns a tile takes. The screen picks which of the three counts. */
const SPAN = 'min-w-0 col-[span_var(--phone)] md:col-[span_var(--tablet)] wide:col-[span_var(--wide)]'
const span = (phone: number, tablet: number, wide: number) => ({ '--phone': phone, '--tablet': tablet, '--wide': wide }) as CSSProperties

/** Phones with more pots than fit show this many, then "N more". */
const FOLDED = 3

/**
 * The pots, the jars after them and New pot, as cells of the page's grid. `after` holds
 * what goes under the grid: a slim New pot where no row has room for a tile, and the way
 * back from "N more".
 */
export function PotTiles({ pots, chosen, anchor, onPot, onNew, children }: {
  pots: SavingsPot[]
  chosen: string | null
  anchor: string
  onPot: (id: string) => void
  onNew: () => void
  children: (tiles: React.ReactNode, after: React.ReactNode) => React.ReactNode
}) {
  const [all, setAll] = useState(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  const jars = pots.filter((p) => !p.includeInSavings).length
  const count = { pots: pots.length - jars, jars }
  const phone = fitPots(2, count)
  const tablet = fitPots(4, count)
  const wide = fitPots(6, count)
  const folded = phone.folds && !all
  const rest = pots.slice(FOLDED)
  // Folded, the third tile and "N more" make a full row.
  const add = { phone: folded ? null : phone.add, tablet: tablet.add, wide: wide.add }

  function fold(open: boolean) {
    flushSync(() => setAll(open))
    ;(open ? nextRef : moreRef).current?.focus()
  }

  const tiles = (
    <>
      {pots.map((p, i) => (
        <li
          key={p.id}
          className={cn(SPAN, folded && i >= FOLDED && 'max-md:hidden')}
          style={span(phone.widths[i], tablet.widths[i], wide.widths[i])}
        >
          <PotTile
            ref={i === FOLDED ? nextRef : undefined}
            pot={p}
            on={p.id === chosen}
            half={{ phone: phone.widths[i] === 1, wide: wide.widths[i] === 1 }}
            anchor={anchor}
            onPot={onPot}
          />
        </li>
      ))}
      {folded && (
        <li className="md:hidden">
          <button
            ref={moreRef}
            type="button"
            aria-expanded={false}
            aria-label={`${rest.length} more: ${rest.map((p) => p.name).join(', ')}`}
            onClick={() => fold(true)}
            className={cn('calm-card hover:bg-accent', TILE, rest.some((p) => p.id === chosen) && CHOSEN)}
          >
            <span className="flex w-full items-center justify-between text-[13px] leading-5 font-medium">
              {rest.length} more<ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <span className="mt-1 line-clamp-3 text-[12.5px] leading-[18px] text-muted-foreground">{rest.map((p) => p.name).join(', ')}</span>
            <span className="mt-auto flex gap-1.5" aria-hidden="true">
              {rest.slice(0, 6).map((p) => <i key={p.id} className="size-3.5 rounded-[5px]" style={{ background: p.color }} />)}
            </span>
          </button>
        </li>
      )}
      {(add.phone || add.tablet || add.wide) && (
        <li
          className={cn(
            SPAN, 'wide:row-[span_var(--rows)]',
            add.phone ? 'max-md:block' : 'max-md:hidden',
            add.tablet ? 'md:max-wide:block' : 'md:max-wide:hidden',
            add.wide ? 'wide:block' : 'wide:hidden',
          )}
          style={{ ...span(add.phone?.[0] ?? 1, add.tablet?.[0] ?? 1, add.wide?.[0] ?? 1), '--rows': add.wide?.[1] ?? 1 } as CSSProperties}
        >
          <button type="button" onClick={onNew} className={cn(NEW, 'size-full')}><Plus aria-hidden className="size-[18px]" />New pot</button>
        </li>
      )}
    </>
  )

  const after = (
    <>
      <button
        type="button"
        onClick={onNew}
        className={cn(NEW, 'mt-2.5 h-[52px] w-full md:mt-3', add.phone && 'max-md:hidden', add.tablet && 'md:max-wide:hidden', add.wide && 'wide:hidden')}
      >
        <Plus aria-hidden className="size-[18px]" />New pot
      </button>
      {phone.folds && all && (
        <div className="mt-2.5 grid md:hidden">
          <Button variant="surface" onClick={() => fold(false)}>Show fewer</Button>
        </div>
      )}
    </>
  )

  return children(tiles, after)
}

function PotTile({ ref, pot, on, half, anchor, onPot }: {
  ref?: React.Ref<HTMLButtonElement>
  pot: SavingsPot
  on: boolean
  /** Where the tile is half as wide as the others. */
  half: { phone: boolean; wide: boolean }
  anchor: string
  onPot: (id: string) => void
}) {
  const jar = !pot.includeInSavings
  const amount = fmtAnchor(pot.balance, anchor)
  const change = jar ? 'Not in savings' : pot.thisMonth === 0 ? 'No change this month' : `${fmtSigned(pot.thisMonth, anchor)} this month`
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={on}
      aria-label={`${pot.name}, ${amount}, ${jar ? '' : `${pot.share}% of savings, `}${change}`}
      onClick={() => onPot(pot.id)}
      className={cn(TILE, jar ? 'rounded-[26px] border-[1.5px] border-border hover:bg-card' : 'calm-card hover:bg-accent', on && CHOSEN)}
    >
      <span className="flex w-full items-center justify-between gap-2 text-[13px] leading-5">
        <span className="truncate font-medium">{pot.name}</span>
        {!jar && <span className="tabular shrink-0 text-muted-foreground">{pot.share}%</span>}
      </span>
      {/* About nine characters fit across a half-width tile at full size. */}
      <span
        className={cn(
          'tabular text-[length:calc(26px*var(--k))] leading-8 font-medium tracking-[-0.04em] whitespace-nowrap [--k:1] md:[--k:1]',
          half.phone && 'max-md:[--k:var(--fit)]', half.wide && 'wide:[--k:var(--fit)]', pot.balance < 0 && 'text-expense',
        )}
        style={{ '--fit': Math.min(1, 8.8 / amount.length).toFixed(3) } as CSSProperties}
      >
        {amount}
      </span>
      {!jar && (
        <span className="mt-auto mb-2 block h-3.5 w-full shrink-0 overflow-hidden rounded-full bg-foreground/12" aria-hidden="true">
          <i className="motion-bar-x block h-full" style={{ width: `${pot.share}%`, background: pot.color }} />
        </span>
      )}
      <span className={cn('tabular block w-full truncate text-[12.5px] leading-[18px] text-muted-foreground', jar && 'mt-auto')}>{change}</span>
    </button>
  )
}
