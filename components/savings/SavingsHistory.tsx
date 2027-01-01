'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { PICKER_OFF, PICKER_ON, PICKER_OPTION, PICKER_TRACK } from '@/components/ui/picker'
import { fmtOriginal } from '@/lib/foreign-currencies'
import { fmtAnchor, fmtDate, fmtSigned } from '@/lib/format'
import type { SavingsPot } from '@/lib/savings/summary'
import type { SavingsMovement, SavingsScope } from '@/lib/savings/year'
import { cn } from '@/lib/utils'

const PAGE = 12
const COLUMNS = 'grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 px-5 md:grid-cols-[18px_minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] desk:grid-cols-[18px_minmax(0,2fr)_repeat(4,minmax(0,1fr))] md:px-6'
const ROW = 'w-full text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60'

function monthLong(key: string) {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** Every month with a deposit or a withdrawal in it, newest first, opening to its rows. */
export function SavingsHistory({ scope, pots, chosen, month, open, anchor, onPot, onRow, onEdit }: {
  scope: SavingsScope
  pots: SavingsPot[]
  chosen: string | null
  /** The chart's month, which is always among the rows shown. */
  month: string
  open: string[]
  anchor: string
  onPot: (id: string | null) => void
  onRow: (month: string) => void
  onEdit: (movement: SavingsMovement) => void
}) {
  const total = pots.some((p) => p.includeInSavings) && pots.some((p) => !p.includeInSavings) ? 'Total savings' : 'All pots'
  return (
    <section aria-labelledby="savings-history" className="calm-card mt-2.5 overflow-hidden md:mt-3">
      <div className="flex items-center justify-between gap-x-6 gap-y-2.5 px-5 pt-4 pb-3.5 max-md:flex-col max-md:items-stretch md:px-6 md:pr-4">
        <h2 id="savings-history" className="text-[15px] leading-6 font-semibold tracking-tight">History</h2>
        {pots.length > 1 && <PotFilter options={[{ id: null, name: total }, ...pots]} chosen={chosen} onPot={onPot} />}
      </div>
      <Months key={chosen} scope={scope} pots={pots} month={month} open={open} anchor={anchor} onRow={onRow} onEdit={onEdit} />
    </section>
  )
}

/** As wide as the card on phones. Scrolls sideways when the names do not fit, and keeps the chosen one in sight. */
function PotFilter({ options, chosen, onPot }: {
  options: { id: string | null; name: string }[]
  chosen: string | null
  onPot: (id: string | null) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const track = trackRef.current
    const button = track?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!track || !button) return
    // Only the track moves: `scrollIntoView` would also scroll the page down to the table.
    track.scrollTo({ left: button.offsetLeft - (track.clientWidth - button.offsetWidth) / 2 })
  }, [chosen])
  return (
    <div ref={trackRef} role="group" aria-label="Filter by pot" className={cn('relative flex min-w-0 overflow-x-auto [scrollbar-width:none]', PICKER_TRACK)}>
      {options.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={p.id === chosen}
          onClick={() => { if (p.id !== chosen) onPot(p.id) }}
          className={cn(
            PICKER_OPTION,
            // Taps also count on the track's 3px above and below.
            'relative h-[34px] shrink-0 px-3.5 text-[12.5px] font-medium whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-[3px] max-md:grow max-md:px-2.5 desk:h-8 desk:text-[13px]',
            p.id === chosen ? PICKER_ON : PICKER_OFF,
          )}
        >
          {p.name}
        </button>
      ))}
    </div>
  )
}

function Months({ scope, pots, month, open, anchor, onRow, onEdit }: Pick<Parameters<typeof SavingsHistory>[0], 'scope' | 'pots' | 'month' | 'open' | 'anchor' | 'onRow' | 'onEdit'>) {
  const [limit, setLimit] = useState(PAGE)
  const months = scope.months.filter((m) => scope.items.has(m.month)).reverse()
  const shown = Math.max(limit, months.findIndex((m) => m.month === month) + 1)
  const potById = new Map(pots.map((p) => [p.id, p]))

  if (months.length === 0) return <p className="px-6 pt-6 pb-10 text-center text-[13px] text-muted-foreground">No deposits or withdrawals yet.</p>
  return (
    <>
      <div className={cn(COLUMNS, 'border-b border-border/60 pb-2 text-[13px] text-muted-foreground max-md:hidden')}>
        <span /><span>Month</span>
        <span className="text-right">In</span><span className="text-right">Out</span>
        <span className="text-right">Net</span><span className="text-right">Total after</span>
      </div>
      <ul className="motion-swap text-[13px] max-md:border-t max-md:border-border/60 desk:text-sm">
        {months.slice(0, shown).map((m) => {
          const isOpen = open.includes(m.month)
          return (
            <li key={m.month} className="border-b border-border/60 last:border-b-0">
              <button type="button" aria-expanded={isOpen} onClick={() => onRow(m.month)} className={cn(COLUMNS, ROW, 'min-h-[60px] py-2 md:min-h-[52px]')}>
                <ChevronRight className={cn('size-4 text-muted-foreground transition-transform motion-reduce:transition-none', isOpen && 'rotate-90')} aria-hidden="true" />
                <span className="min-w-0">
                  <span className={cn('block', isOpen && 'font-semibold')}>{monthLong(m.month)}</span>
                  <span className="tabular block text-[12px] leading-[18px] text-muted-foreground md:hidden">
                    {m.out > 0 && `−${fmtAnchor(m.out, anchor)} withdrawn · `}total after {fmtAnchor(m.totalAfter, anchor)}
                  </span>
                </span>
                <Figure className="max-md:hidden">{m.in > 0 ? `+${fmtAnchor(m.in, anchor)}` : '—'}</Figure>
                <Figure className={cn('max-md:hidden', m.out > 0 ? 'text-expense' : 'text-muted-foreground')}>{m.out > 0 ? `−${fmtAnchor(m.out, anchor)}` : '—'}</Figure>
                <Figure className={m.net < 0 ? 'text-expense' : 'text-[color-mix(in_srgb,hsl(var(--savings))_74%,hsl(var(--foreground)))]'}>{fmtSigned(m.net, anchor)}</Figure>
                <Figure className="max-md:hidden">{fmtAnchor(m.totalAfter, anchor)}</Figure>
              </button>
              {isOpen && (
                <ul className="motion-swap bg-foreground/[.03] py-1">
                  {scope.items.get(m.month)!.map((row) => <Movement key={row.id} row={row} pot={potById.get(row.categoryId)} onEdit={onEdit} />)}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {months.length > shown && (
        <div className="flex justify-center border-t border-border/60">
          <button
            type="button"
            onClick={() => setLimit(shown + PAGE)}
            className="min-h-11 rounded-full px-4 text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            Show earlier months ({months.length - shown})
          </button>
        </div>
      )}
    </>
  )
}

function Figure({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn('tabular text-right whitespace-nowrap', className)}>{children}</span>
}

/** In its own currency, in the column it belongs to. */
function Movement({ row, pot, onEdit }: { row: SavingsMovement; pot: SavingsPot | undefined; onEdit: (row: SavingsMovement) => void }) {
  const out = row.type === 'WITHDRAWAL'
  const day = fmtDate(row.date, { short: true })
  return (
    <li>
      <button
        type="button"
        onClick={() => onEdit(row)}
        aria-label={`Edit ${out ? 'withdrawal' : 'deposit'}: ${fmtDate(row.date)}, ${row.description}, ${pot?.name ?? ''}`}
        className={cn(COLUMNS, ROW, 'min-h-[52px] py-1.5 desk:min-h-11')}
      >
        <span />
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="tabular w-[52px] shrink-0 text-muted-foreground max-desk:hidden">{day}</span>
          <i className="size-2.5 shrink-0 rounded-[4px]" style={{ background: pot?.color }} aria-hidden="true" />
          <span className="min-w-0">
            <span className="block truncate">{row.description}<span className="text-muted-foreground max-desk:hidden"> · {pot?.name}</span></span>
            <span className="tabular flex text-[12px] leading-[18px] text-muted-foreground desk:hidden">
              {/* A long name is cut before the date is. */}
              <span className="truncate">{pot?.name}</span><span className="shrink-0">, {day}</span>
            </span>
          </span>
        </span>
        <Figure className={out ? 'text-expense md:col-start-4' : undefined}>{out ? '−' : '+'}{row.original ? fmtOriginal(row.original) : fmtAnchor(row.amount, row.currency)}</Figure>
      </button>
    </li>
  )
}
