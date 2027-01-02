'use client'

import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type ReactNode, type Ref, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import dynamic from 'next/dynamic'
import { Grip, Pipette, Trash2 } from 'lucide-react'
import { deleteCategory, upsertCategory } from '@/server-actions/categories'
import { AutoFileRules, type AutoFileRule } from '@/components/categories/AutoFileRules'
import { DeleteCategory } from '@/components/categories/DeleteCategory'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { KindStrip } from '@/components/finance/KindStrip'
import { Button } from '@/components/ui/button'
import { SheetQuestion, useDiscardGuard, type SheetGuard } from '@/components/ui/discard-guard'
import { Input } from '@/components/ui/input'
import { OptionSwitch } from '@/components/ui/option-switch'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { balanceEffect, savingsEffect } from '@/lib/categories/balance-effect'
import type { CategoryKindName } from '@/lib/transactions/type'
import { CATEGORY_COLORS, freeCategoryColors, parseHexColor } from '@/lib/colors'
import { fmtAnchor } from '@/lib/format'
import { hasUnsavedInput } from '@/lib/forms/unsaved'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { FormError } from '@/components/ui/form-error'
import { settle } from '@/lib/settle'
import { notify } from '@/lib/ui-notify'
import { cn } from '@/lib/utils'

/** Only needed once a category sheet opens, so it stays off the page's initial JS. */
const HexColorPicker = dynamic(
  () => import('react-colorful').then((m) => m.HexColorPicker),
  { ssr: false, loading: () => <Skeleton className="h-[176px] w-full rounded-md xl:h-[168px]" /> },
)

export interface CategoryRow {
  id: string
  name: string
  color: string
  kind: CategoryKindName
  includeInBalance: boolean
  includeInSavings: boolean
  txCount: number
  txTotalHUF: number
  /** Recurring rules filed here, archived ones included. */
  ruleCount: number
  rules: AutoFileRule[]
}

/** What the sheet was opened for: an existing category, perhaps to delete it, or a new one of a kind. */
export type CategoryFormTarget = { key: number; kind: CategoryKindName; category: CategoryRow | null; deleting?: boolean }

interface FormProps {
  target: CategoryFormTarget
  /** Every category, for the colours already in use. */
  categories: CategoryRow[]
  anchorCurrency: string
  onClose: () => void
}

/**
 * Add or edit a category, in the transaction sheet's shell: a panel on the right
 * above 1024px, a bottom sheet below. `target` outlives `open`, so the content
 * holds still while the sheet slides away.
 */
export function CategoryForm({ open, target, ...props }: Omit<FormProps, 'target'> & {
  open: boolean
  target: CategoryFormTarget | null
}) {
  const useBottomSheet = useIsMobile('(max-width: 1024px)', true)
  const nameRef = useRef<HTMLInputElement>(null)
  const dirtyRef = useRef(false)
  const keepRef = useRef<HTMLButtonElement>(null)
  const [deleting, startDelete] = useTransition()
  const guard = useDiscardGuard({
    open,
    isDirty: () => dirtyRef.current,
    onClose: props.onClose,
    busy: deleting,
    startWith: target?.deleting ? 'delete' : null,
  })

  const saved = target?.category
  // The live row: a payment or an auto-file rule can arrive while the sheet is open.
  const current = saved && (props.categories.find((c) => c.id === saved.id) ?? saved)

  function submitDelete(id: string, replacementId?: string) {
    startDelete(async () => {
      try {
        const result = await deleteCategory(id, replacementId)
        if ('error' in result) notify.error(`${current?.name ?? 'Category'} not deleted`, { detail: result.error })
        else props.onClose()
      } catch {
        notify.error(`${current?.name ?? 'Category'} not deleted`, { detail: 'Try again.' })
      }
    })
  }

  return (
    <Sheet open={open} onOpenChange={guard.onOpenChange}>
      <SheetContent
        side={useBottomSheet ? 'bottom' : 'right'}
        // As in the transaction sheet: a new entry on desktop starts in the headline,
        // and on touch the keyboard waits for a tap.
        initialFocus={target?.deleting ? keepRef : useBottomSheet || target?.category ? undefined : nameRef}
      >
        <SheetHeader title={target?.category ? 'Edit category' : 'New category'} />
        {target && (
          <FormBody
            key={target.key}
            target={target}
            nameRef={nameRef}
            dirtyRef={dirtyRef}
            guard={guard}
            question={current && (
              <DeleteCategory
                category={current}
                categories={props.categories}
                pending={deleting}
                onKeep={guard.keep}
                onDelete={(replacementId) => submitDelete(current.id, replacementId)}
                keepRef={keepRef}
              />
            )}
            {...props}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function FormBody({ target, categories, anchorCurrency, nameRef, dirtyRef, guard, question, onClose }: FormProps & {
  nameRef: RefObject<HTMLInputElement | null>
  dirtyRef: RefObject<boolean>
  guard: SheetGuard
  question: ReactNode
}) {
  const saved = target.category
  const id = useId()
  const hexRef = useRef<HTMLInputElement>(null)
  const pickerButtonRef = useRef<HTMLButtonElement>(null)
  const swatchesButtonRef = useRef<HTMLButtonElement>(null)
  const [isPending, startTransition] = useTransition()

  /** Colours other categories of `kind` use, and who uses them. */
  const usedBy = (kind: CategoryKindName) => new Map(
    categories.filter((c) => c.kind === kind && c.id !== saved?.id).map((c) => [c.color.toUpperCase(), c.name]),
  )
  const firstFree = (kind: CategoryKindName) => freeCategoryColors(usedBy(kind).keys())[0]?.hex

  const [kind, setKind] = useState(target.kind)
  const [name, setName] = useState(saved?.name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [includeInBalance, setIncludeInBalance] = useState(saved?.includeInBalance ?? true)
  const [includeInSavings, setIncludeInSavings] = useState(saved?.includeInSavings ?? true)
  // Always a valid colour, so the avatar never flickers while a hex is half typed.
  const [color, setColor] = useState(() => saved?.color.toUpperCase() ?? firstFree(target.kind) ?? CATEGORY_COLORS[0].hex)
  const [hexText, setHexText] = useState<string>(color)
  // The colour the user chose, or the saved one. A kind that already uses it borrows
  // a free one, and switching back returns the choice.
  const [chosen, setChosen] = useState<string | null>(saved ? color : null)
  const [customOpen, setCustomOpen] = useState<boolean>(() => !saved && !firstFree(target.kind))

  const used = usedBy(kind)
  const savedColor = saved?.color.toUpperCase()
  const swatches = CATEGORY_COLORS.filter((c) => !used.has(c.hex) || c.hex === savedColor)
  const hiddenCount = CATEGORY_COLORS.length - swatches.length
  const onSwatch = swatches.some((c) => c.hex === color)
  const hexInvalid = parseHexColor(hexText) === null
  const clash = hexInvalid ? undefined : used.get(color)

  const balanceChange = saved && balanceEffect({
    kind: saved.kind, total: saved.txTotalHUF, saved: saved.includeInBalance, next: includeInBalance,
  })
  const savingsChange = saved?.kind === 'SAVINGS' && savingsEffect({
    total: saved.txTotalHUF, saved: saved.includeInSavings, next: includeInSavings,
  })

  const dirty = hasUnsavedInput(
    { name, color, kind, includeInBalance, includeInSavings },
    saved && {
      name: saved.name, color: saved.color.toUpperCase(), kind: saved.kind,
      includeInBalance: saved.includeInBalance, includeInSavings: saved.includeInSavings,
    },
    ['name'],
  )
  useEffect(() => { dirtyRef.current = dirty }, [dirtyRef, dirty])

  function applyColor(hex: string) {
    setColor(hex)
    setHexText(hex)
  }

  function chooseColor(hex: string) {
    applyColor(hex)
    setChosen(hex)
  }

  function typeHex(text: string) {
    setHexText(text)
    const hex = parseHexColor(text)
    if (hex) {
      setColor(hex)
      setChosen(hex)
    }
  }

  /** Swap the swatches for the picker or back. Focus follows, since the side it was on goes inert. */
  function swapColours(open: boolean) {
    flushSync(() => {
      setCustomOpen(open)
      // A half-typed hex would otherwise stay wrong out of sight.
      if (!open) setHexText(color)
    })
    ;(open ? swatchesButtonRef : pickerButtonRef).current?.focus({ preventScroll: true })
  }

  function changeKind(next: CategoryKindName) {
    if (next === kind) return
    setKind(next)
    const free = firstFree(next)
    applyColor(chosen && !usedBy(next).has(chosen) ? chosen : free ?? chosen ?? color)
    if (!free) setCustomOpen(true)
  }

  // Why Save did nothing. It goes when a field changes or Save is pressed again.
  const [problem, setProblem] = useState<string | null>(null)

  function submit() {
    if (isPending) return
    setProblem(null)
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError('Name is required')
      nameRef.current?.focus()
      return
    }
    if (hexInvalid) {
      hexRef.current?.focus()
      return
    }
    startTransition(async () => {
      const result = await settle(upsertCategory({ id: saved?.id, name: trimmed, color, kind, includeInBalance, includeInSavings }))
      if ('failed' in result) {
        setProblem(result.error)
        return
      }
      if ('error' in result) {
        setNameError(result.error)
        nameRef.current?.focus()
        return
      }
      onClose()
    })
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); submit() }}
      onChange={() => setProblem(null)}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          if (guard.asking) return
          submit()
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div inert={!!guard.asking} className="transition-opacity inert:shrink-[99] inert:opacity-[.32] min-h-0 flex-1 space-y-[18px] overflow-y-auto overscroll-contain px-5 min-[1025px]:px-6 pt-1.5 pb-5">
        <KindStrip label="Kind" value={kind} onChange={changeKind} />

        {/* Name: the sheet's headline, beside the avatar it will have in lists */}
        <div>
          <div className="flex min-h-14 items-center gap-3.5">
            <CategoryAvatar name={name} color={color} size={52} />
            <div className="min-w-0 flex-1">
              <input
                ref={nameRef}
                type="text"
                autoComplete="off"
                maxLength={100}
                aria-label="Name"
                placeholder="Name"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? `${id}-name-error` : undefined}
                value={name}
                onChange={(e) => { setName(e.target.value); setNameError(null) }}
                className={cn(
                  'block h-9 w-full bg-transparent font-light tracking-[-0.02em] outline-hidden placeholder:text-muted-foreground',
                  name.length > 17 ? 'text-[20px]' : name.length > 13 ? 'text-[24px]' : 'text-[28px]',
                )}
              />
              {saved && (
                <div className="tabular text-[13px] leading-5 text-muted-foreground">
                  {saved.txCount} transaction{saved.txCount === 1 ? '' : 's'}
                  {saved.txTotalHUF !== 0 && ` · ${fmtAnchor(saved.txTotalHUF, anchorCurrency)}`}
                </div>
              )}
            </div>
          </div>
          {nameError && <p id={`${id}-name-error`} role="alert" className="mt-1 text-[12px] text-destructive">{nameError}</p>}
        </div>

        {/* Colour: the free swatches, or the picker in their place (`.colour-swap` in globals.css) */}
        <div className="space-y-1">
          <div
            className="colour-swap"
            data-open={customOpen || undefined}
            style={{ '--rows': Math.floor(swatches.length / 8) + 1, '--dropper': swatches.length % 8 } as CSSProperties}
          >
            <div role="group" aria-label="Colour" inert={customOpen} className="colour-swap-grid -inset-x-2 grid grid-cols-8">
              {swatches.map((c, i) => (
                <SwatchButton
                  key={c.hex}
                  label={c.name}
                  pressed={color === c.hex}
                  onClick={() => chooseColor(c.hex)}
                  className="colour-swap-swatch"
                  style={towardDropper(i, swatches.length)}
                >
                  <span
                    className="size-7 rounded-full xl:size-[26px]"
                    style={{ background: c.hex, boxShadow: color === c.hex ? selectedRing(c.hex) : undefined }}
                  />
                </SwatchButton>
              ))}
              <SwatchButton
                ref={pickerButtonRef}
                label="Pick your own colour"
                expanded={customOpen}
                onClick={() => swapColours(true)}
                className="colour-swap-dropper"
              >
                <span
                  className={cn(
                    'grid size-7 place-items-center rounded-full xl:size-[26px]',
                    // The icon sits on the colour itself, which is light or mid-tone in both themes.
                    onSwatch ? 'border border-dashed border-muted-foreground/60 text-muted-foreground' : 'text-black/80',
                  )}
                  style={onSwatch ? undefined : { background: color, boxShadow: selectedRing(color) }}
                >
                  <Pipette className="size-[13px]" aria-hidden />
                </span>
              </SwatchButton>
            </div>

            <div inert={!customOpen} data-base-ui-swipe-ignore="" className="category-picker inset-x-0">
              <HexColorPicker color={color} onChange={(hex) => chooseColor(hex.toUpperCase())} />
              <div className="absolute right-0 bottom-0 flex gap-3">
                <Input
                  ref={hexRef}
                  aria-label="Hex colour"
                  value={hexText}
                  onChange={(e) => typeHex(e.target.value)}
                  onBlur={() => { if (!hexInvalid) setHexText(color) }}
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={hexInvalid}
                  aria-describedby={hexInvalid ? `${id}-hex-error` : undefined}
                  className="category-picker-hex h-11 w-[104px] px-3 font-mono sm:text-[13px] xl:h-9"
                />
                <button
                  ref={swatchesButtonRef}
                  type="button"
                  aria-label="Back to swatches"
                  title="Back to swatches"
                  onClick={() => swapColours(false)}
                  className="category-picker-back grid size-11 place-items-center rounded-[10px] bg-secondary text-secondary-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 xl:size-9"
                >
                  <Grip className="size-[18px]" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          {clash && (
            <p role="status" className="text-[12px] leading-[17px] text-warning-ink">Also used by {clash}</p>
          )}
          {hexInvalid && (
            <p id={`${id}-hex-error`} role="alert" className="text-[12px] leading-[17px] text-destructive">Use six digits, like #3FBF7F</p>
          )}
          {hiddenCount > 0 && (
            <p className="tabular text-[12px] leading-[17px] text-muted-foreground">
              {swatches.length === 0
                ? `All ${hiddenCount} colours are in use by other ${kind.toLowerCase()} categories`
                : `${hiddenCount} more in use by other ${kind.toLowerCase()} categories`}
            </p>
          )}
        </div>

        <section aria-labelledby={`${id}-options`} className="space-y-1">
          <h3 id={`${id}-options`} className="text-[13px] font-medium leading-5">Options</h3>
          <div>
            <OptionSwitch
              id={`${id}-balance`}
              label="Include in balance"
              about="Counts toward your running balance"
              checked={includeInBalance}
              onChange={setIncludeInBalance}
              effect={balanceChange && <><span className="text-foreground">{fmtAnchor(balanceChange.amount, anchorCurrency)}</span> {balanceChange.text}</>}
            />
            {kind === 'SAVINGS' && (
              <OptionSwitch
                id={`${id}-savings`}
                label="Include in savings"
                about="Counts toward your total savings"
                checked={includeInSavings}
                onChange={setIncludeInSavings}
                effect={savingsChange && <><span className="text-foreground">{fmtAnchor(savingsChange.amount, anchorCurrency)}</span> {savingsChange.text}</>}
              />
            )}
            {/* A rule needs a saved category to point at. */}
            {saved && <AutoFileRules categoryId={saved.id} initialRules={saved.rules} />}
          </div>
        </section>
      </div>

      {/* Footer: stays put while the fields scroll */}
      <SheetQuestion guard={guard} question={question}>
        <div className="flex shrink-0 flex-wrap gap-2.5 border-t border-border pt-3 pl-[max(env(safe-area-inset-left),1.25rem)] pr-[max(env(safe-area-inset-right),1.25rem)] min-[1025px]:pl-[max(env(safe-area-inset-left),1.5rem)] min-[1025px]:pr-[max(env(safe-area-inset-right),1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          <FormError>{problem}</FormError>
          {saved && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Delete this category"
              title="Delete"
              disabled={isPending}
              data-question-trigger
              onClick={guard.ask}
              className="-ml-2.5 self-center text-destructive hover:bg-transparent hover:text-destructive/75 dark:hover:bg-transparent"
            >
              <Trash2 className="size-[18px]" />
            </Button>
          )}
          <Button type="submit" size="sheet" disabled={isPending} className="min-w-0 flex-1 shrink">
            <span className="truncate">{saved ? 'Save changes' : `Add ${kind.toLowerCase()} category`}</span>
            <span aria-hidden className="hidden text-[13px] opacity-75 min-[1025px]:inline">⌘↵</span>
          </Button>
        </div>
      </SheetQuestion>
    </form>
  )
}

const selectedRing = (hex: string) => `0 0 0 2.5px hsl(var(--card)), 0 0 0 4.5px ${hex}`

/** How far a swatch sits from the dropper, in cells: it leaves toward it and the nearest go first. */
function towardDropper(index: number, dropper: number): CSSProperties {
  const x = (dropper % 8) - (index % 8)
  const y = Math.floor(dropper / 8) - Math.floor(index / 8)
  return { '--x': x, '--y': y, '--far': Math.hypot(x, y).toFixed(2) } as CSSProperties
}

/** One 44px cell of the colour grid (40px from `xl`), around a smaller swatch. */
function SwatchButton({ ref, label, pressed, expanded, onClick, className, style, children }: {
  ref?: Ref<HTMLButtonElement>
  label: string
  pressed?: boolean
  expanded?: boolean
  onClick: () => void
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
      style={style}
      className={cn('grid h-11 place-items-center rounded-[10px] xl:h-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60', className)}
    >
      {children}
    </button>
  )
}
