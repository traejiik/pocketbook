'use client'

import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { ArrowDown, Minus, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import type { CategoryDrawer, DrawerRow } from '@/lib/categories/overview'
import { fmtAnchor } from '@/lib/format'
import type { CategoryKindName } from '@/lib/transactions/type'
import { cn } from '@/lib/utils'

const KIND: Record<CategoryKindName, { title: string; word: string; Icon: LucideIcon; tone: string }> = {
  EXPENSE: { title: 'Expenses', word: 'expense', Icon: Minus, tone: 'text-expense' },
  INCOME: { title: 'Income', word: 'income', Icon: Plus, tone: 'text-income' },
  SAVINGS: { title: 'Savings', word: 'savings', Icon: ArrowDown, tone: 'text-savings' },
}

const MOVE = 'ease-[cubic-bezier(.32,.72,0,1)] motion-reduce:transition-none'
const ICON_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

interface Actions {
  onToggle: (kind: CategoryKindName) => void
  onEdit: (category: CategoryRow) => void
  onDelete: (category: CategoryRow) => void
  onNew: (kind: CategoryKindName) => void
}

/**
 * Categories by type, one drawer open at a time. From 1241px they stand side by side and
 * the open one takes the room that is left; below that they stack and the page scrolls.
 */
export function CategoryDrawers({ drawers, open, anchor, ...actions }: Actions & {
  drawers: CategoryDrawer[]
  open: CategoryKindName | null
  anchor: string
}) {
  return (
    <div data-drawers className="flex flex-col gap-2.5 md:gap-3 wide:h-[680px] wide:flex-row">
      {drawers.map((d) => <Drawer key={d.kind} drawer={d} open={open === d.kind} grows={open === null || open === d.kind} anchor={anchor} {...actions} />)}
    </div>
  )
}

function Drawer({ drawer, open, grows, anchor, onToggle, onEdit, onDelete, onNew }: Actions & {
  drawer: CategoryDrawer
  open: boolean
  /** Takes the room that is left in the row: the open one, or all three when none is open. */
  grows: boolean
  anchor: string
}) {
  const { kind, rows, missing } = drawer
  const { title, word, Icon, tone } = KIND[kind]
  const total = fmtAnchor(drawer.total, anchor)
  // A total this long would be cut off, so it gets smaller instead.
  const fit = { '--fit': Math.min(1, 13 / total.length).toFixed(3) } as CSSProperties
  const listId = useId()

  // A longer drawer above this one may be closing, which pulls the page up. While any of them
  // is still moving, this header is kept in sight.
  const headerRef = useRef<HTMLButtonElement>(null)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    was.current = open
    if (!open) return
    let frame = requestAnimationFrame(function keep() {
      const header = headerRef.current
      if (!header) return
      header.scrollIntoView({ block: 'nearest' })
      const moving = header.closest('[data-drawers]')?.getAnimations({ subtree: true })
        .some((a) => (a as CSSTransition).transitionProperty === 'grid-template-rows')
      if (moving) frame = requestAnimationFrame(keep)
    })
    return () => cancelAnimationFrame(frame)
  }, [open])

  return (
    // `flex-grow` goes from 0 to 1 while another goes from 1 to 0, so the row stays full.
    <section
      aria-label={title}
      className={cn(
        'calm-card relative flex min-w-0 flex-col overflow-hidden p-2.5 wide:basis-[176px] wide:transition-[flex-grow] wide:duration-[400ms]', MOVE,
        grows ? 'wide:grow' : 'wide:grow-0',
      )}
    >
      <button
        ref={headerRef}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => onToggle(kind)}
        className={cn(
          'flex h-16 w-full shrink-0 scroll-mt-24 items-center gap-2.5 rounded-[18px] px-2 text-left transition-colors duration-200 motion-reduce:transition-none md:px-3 wide:h-[84px] wide:px-2',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
          // Closed, the whole card opens it.
          open ? 'bg-tile text-tile-foreground focus-visible:ring-tile-foreground/60' : 'after:absolute after:inset-0 after:rounded-[26px] hover:after:bg-foreground/4',
        )}
      >
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', tone, open ? 'bg-card' : 'bg-[color-mix(in_srgb,currentColor_16%,transparent)]')}>
          <Icon className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base leading-5 font-medium">{title}</span>
          <span className={cn('tabular block truncate leading-5', open ? 'text-[13px]' : 'text-[length:calc(13px*var(--fit))]')} style={fit}>
            {open ? `${rows.length} ${rows.length === 1 ? 'category' : 'categories'}` : total}
          </span>
        </span>
        {open && (
          <span className="motion-swap shrink-0 pr-1.5 text-right whitespace-nowrap">
            <b
              className="tabular block text-[length:calc(var(--fig)*var(--fit))] leading-7 font-semibold tracking-[-0.045em] [--fig:23px] md:[--fig:26px] wide:leading-10 wide:[--fig:36px]"
              style={fit}
            >
              {total}
            </b>
            <span className="tabular block text-[12.5px] leading-4">{missing > 0 ? `${missing} without FX` : 'Last 3 months'}</span>
          </span>
        )}
      </button>

      <Avatars rows={rows} shown={!open} />

      <div
        id={listId}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-[360ms] wide:min-h-0 wide:flex-1 wide:grid-rows-[minmax(0,1fr)]', MOVE,
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden wide:overflow-y-auto wide:overscroll-contain">
          {rows.length > 0 ? (
            <ul className="pt-2">
              {rows.map((row) => <Row key={row.category.id} row={row} anchor={anchor} onEdit={onEdit} onDelete={onDelete} />)}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">No {word} categories yet</p>
          )}
          <button
            type="button"
            onClick={() => onNew(kind)}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[24px] border-[1.5px] border-dashed border-foreground/26 px-4 text-[13.5px] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
          >
            <Plus className="size-[18px] shrink-0" aria-hidden="true" />New {word} category
          </button>
        </div>
      </div>
    </section>
  )
}

/** What a closed drawer holds: a row on the right of its header, or a column at the bottom from 1241px. */
function Avatars({ rows, shown }: { rows: DrawerRow[]; shown: boolean }) {
  const cut = rows.length > 11 ? 10 : rows.length
  const phone = rows.length > 4 ? 3 : rows.length
  const rest = 'flex size-[34px] items-center justify-center rounded-xl bg-secondary text-[13px] font-semibold text-secondary-foreground wide:size-[42px] wide:rounded-[14px]'
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute top-[25px] right-[18px] flex gap-1 transition-opacity duration-200 motion-reduce:transition-none wide:top-auto wide:right-auto wide:bottom-[18px] wide:left-[18px] wide:flex-col',
        !shown && 'opacity-0',
      )}
    >
      {rows.slice(0, cut).map(({ category }, i) => (
        <span key={category.id} className={cn('flex size-[34px] wide:size-[42px]', i >= phone && 'max-md:hidden')}>
          <CategoryAvatar solid name={category.name} color={category.color} size={42} className="max-wide:!size-[34px] max-wide:rounded-xl wide:rounded-[14px]" />
        </span>
      ))}
      {rows.length > phone && <span className={cn(rest, 'md:hidden')}>+{rows.length - phone}</span>}
      {rows.length > cut && <span className={cn(rest, 'max-md:hidden')}>+{rows.length - cut}</span>}
    </div>
  )
}

/** On phones the whole row edits, and the pencil only says so. Deleting is then in the sheet. */
function Row({ row, anchor, onEdit, onDelete }: { row: DrawerRow; anchor: string } & Pick<Actions, 'onEdit' | 'onDelete'>) {
  const { category, total, count, missing } = row
  const counted = count === 0 ? 'No transactions' : `${count} ${count === 1 ? 'transaction' : 'transactions'}`
  const leftOut = [!category.includeInBalance && 'balance', !category.includeInSavings && 'savings'].filter(Boolean)
  const notes = [missing > 0 && `${missing} without FX`, leftOut.length > 0 && `Not in ${leftOut.join(' or ')}`].filter(Boolean).join(' · ')
  return (
    <li className="relative flex h-14 items-center gap-3 rounded-[18px] pl-3.5 transition-colors hover:bg-accent/40 md:h-[54px] md:pl-5">
      <CategoryAvatar solid name={category.name} color={category.color} className="rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm leading-5 font-medium">{category.name}</span>
        <span className="tabular block truncate text-[12.5px] leading-[18px] text-muted-foreground">
          {/* Phones have room for one of the two. */}
          <span className={cn(notes && 'max-md:hidden')}>{counted}{notes && ' · '}</span>{notes}
        </span>
      </span>
      <span className={cn('tabular shrink-0 text-[14.5px] font-medium whitespace-nowrap md:pr-2', total < 0 && 'text-expense', count === 0 && 'text-muted-foreground')}>
        {count === 0 ? '—' : fmtAnchor(total, anchor)}
      </span>
      <span className="-ml-1.5 flex shrink-0 md:gap-1">
        <button
          type="button"
          onClick={() => onEdit(category)}
          aria-label={`Edit ${category.name}`}
          className={cn(ICON_BUTTON, 'max-md:after:absolute max-md:after:inset-0 max-md:after:rounded-[18px] max-md:focus-visible:ring-0 max-md:focus-visible:after:ring-2 max-md:focus-visible:after:ring-ring/60 max-md:focus-visible:after:ring-inset md:hover:bg-accent md:hover:text-foreground')}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(category)}
          aria-label={`Delete ${category.name}`}
          className={cn(ICON_BUTTON, 'hover:bg-destructive/10 hover:text-destructive max-md:hidden')}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </span>
    </li>
  )
}
