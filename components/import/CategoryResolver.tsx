'use client'

import { Check, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ImportCategory } from '@/server-actions/import'
import { cn } from '@/lib/utils'

export type Kind = 'INCOME' | 'EXPENSE' | 'SAVINGS'

/**
 * One decision. Either every row that carried this unknown category name, or
 * (transaction import, plan 03) every uncategorised row from one merchant.
 */
export type CategoryGap = {
  key: string
  /** The name the file used, or null when the rows carried no category at all. */
  name: string | null
  kind: Kind
  /** Lines of the rows waiting on this decision. */
  lines: number[]
  /** Normalised merchant, for a merchant entry: what Remember saves as the rule's pattern. */
  merchant?: string
  /** The first description from that merchant, as the entry's title. */
  example?: string
  /** What past filing suggests. Shown, never assigned without a tap on Use. */
  suggestedCategoryId?: string | null
}

const KIND_LABEL: Record<Kind, string> = { INCOME: 'income', EXPENSE: 'expense', SAVINGS: 'savings' }

/**
 * Unresolved categories, gathered above the list as one decision each.
 *
 * A file repeats the same unknown category on every row that uses it, so
 * resolving per row meant reading the same sentence and pressing the same button
 * many times, and made every row a different height. Resolving by name instead
 * keeps the list itself uniform and scannable.
 */
export function CategoryResolver({
  gaps,
  categories,
  creating,
  disabled,
  onPick,
  onCreate,
  noun,
  remember,
  onRememberChange,
}: {
  gaps: CategoryGap[]
  categories: ImportCategory[]
  /** The gap key currently being created, for the button's pending label. */
  creating: string | null
  disabled: boolean
  onPick: (gap: CategoryGap, categoryId: string) => void
  onCreate: (gap: CategoryGap) => void
  noun: string
  /** Remember ticks by gap key (merchant entries only). Missing means on. */
  remember?: Record<string, boolean>
  onRememberChange?: (gap: CategoryGap, on: boolean) => void
}) {
  if (gaps.length === 0) return null

  return (
    <section aria-labelledby="import-resolve-heading" className="pt-4">
      <div className="flex items-baseline gap-2 pb-2">
        <h3 id="import-resolve-heading" className="text-[11px] mono uppercase tracking-[0.12em] text-warning-ink font-medium">
          Needs a category
        </h3>
        <span className="mono text-[11px] text-muted-foreground">{gaps.length}</span>
        <div className="flex-1 h-px bg-border ml-1" />
      </div>
      <p className="text-[11.5px] text-muted-foreground pb-2.5">
        {gaps.some((g) => g.merchant)
          ? <>Each choice applies to every {noun} from that merchant, or that used that category name. Remembered merchants are filed automatically next time.</>
          : <>Each choice applies to every {noun} in the file that used that name.</>}
      </p>

      <ul className="calm-inset divide-y divide-border/40 overflow-hidden">
        {gaps.map((gap) => {
          const kindCategories = categories.filter((c) => c.kind === gap.kind)
          const suggested = gap.suggestedCategoryId ? kindCategories.find((c) => c.id === gap.suggestedCategoryId) : undefined
          const title = gap.example ?? gap.name
          const remembering = gap.merchant ? remember?.[gap.key] !== false : false
          return (
            <li key={gap.key} className="px-3 py-3 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
              <div className="min-w-0">
                <div className="text-[13px] font-medium truncate">
                  {title ?? <span className="text-muted-foreground">No category in the file</span>}
                </div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {gap.merchant && gap.merchant !== title?.toLowerCase() && <><span className="mono">{gap.merchant}</span> · </>}
                  {KIND_LABEL[gap.kind]} · <span className="tabular">{gap.lines.length}</span> {noun}{gap.lines.length === 1 ? '' : 's'}
                  {suggested && <> · usually <span className="text-foreground/85">{suggested.name}</span></>}
                </div>
                {gap.merchant && onRememberChange && (
                  <label className="mt-0.5 inline-flex items-center gap-2 text-[11.5px] text-muted-foreground cursor-pointer min-h-11 md:min-h-8">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-primary"
                      checked={remembering}
                      disabled={disabled}
                      onChange={(e) => onRememberChange(gap, e.target.checked)}
                    />
                    Remember for future imports
                  </label>
                )}
              </div>
              {/* A fixed grid, not a flex row: every picker lines up whether or not
                  its gap can be created (a name from the file can, a missing one can't). */}
              <div className="grid grid-cols-[minmax(0,1fr)_92px] sm:grid-cols-[190px_92px] items-center gap-2">
                <Select value="" onValueChange={(v) => v && onPick(gap, v)}>
                  <SelectTrigger
                    aria-label={title ? `Category for ${title}` : `Category for ${KIND_LABEL[gap.kind]} rows with none`}
                    className="h-11! md:h-10! min-[1025px]:h-9! w-full text-[12.5px] border-warning/60 text-warning-ink"
                  >
                    <SelectValue>Pick a category</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {kindCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {suggested ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 md:h-10 min-[1025px]:h-9 w-full px-2 text-[12.5px]"
                    disabled={disabled}
                    aria-label={`Use ${suggested.name} for ${title ?? 'these rows'}`}
                    onClick={() => onPick(gap, suggested.id)}
                  >
                    <Check className="w-3.5 h-3.5 mr-1" />
                    Use
                  </Button>
                ) : gap.name ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 md:h-10 min-[1025px]:h-9 w-full px-2 text-[12.5px]"
                    disabled={disabled}
                    onClick={() => onCreate(gap)}
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    {creating === gap.key ? 'Creating' : 'Create'}
                  </Button>
                ) : (
                  <span aria-hidden />
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Warnings that are not decisions (an unknown rule name), summarised once. */
export function ImportNotices({ notices }: { notices: string[] }) {
  if (notices.length === 0) return null
  return (
    <ul className={cn('pt-3 space-y-1 text-[11.5px] text-muted-foreground')}>
      {notices.map((n) => <li key={n}>{n}</li>)}
    </ul>
  )
}
