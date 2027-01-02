'use client'

import { memo, useCallback, useMemo, useState } from 'react'
import { Check, ChevronDown, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ImportCategory } from '@/server-actions/import'
import { file, type Choices, type Kind, type ReviewItem } from '@/lib/import/review'
import { cn } from '@/lib/utils'
import { amountText, toneOf } from './amount'
import { CategoryDot, CategoryMenu } from './CategoryMenu'

/** Each row carries a category list, so thousands at once would freeze a phone. */
const PAGE = 200

/** What a row says besides its name, category and amount. */
export type RowDetail = {
  /** Under the amount. */
  when: string
  /** After the category. */
  extra?: string
  /** The auto-file rule that filed it. */
  auto?: string
}

/** The rows that will be imported. Every row is one height whatever is in it (rule 16). */
export function ReadyList({ items, ticked, choices, categories, detail, onChoices, onTickAll }: {
  items: ReviewItem[]
  ticked: number
  choices: Choices
  categories: ImportCategory[]
  detail: (item: ReviewItem) => RowDetail
  onChoices: (update: (choices: Choices) => Choices) => void
  onTickAll: (on: boolean) => void
}) {
  const [shown, setShown] = useState(PAGE)
  const byKind = useMemo(() => {
    const of = (kind: Kind) => categories.filter((c) => c.kind === kind)
    return { INCOME: of('INCOME'), EXPENSE: of('EXPENSE'), SAVINGS: of('SAVINGS') }
  }, [categories])
  const onTick = useCallback((line: number, include: boolean) => onChoices((c) => ({ ...c, [line]: { ...c[line], include } })), [onChoices])
  const onPick = useCallback((line: number, categoryId: string) => onChoices((c) => file(c, [line], categoryId)), [onChoices])
  const allOn = ticked === items.length
  const rest = items.length - shown

  return (
    <>
      <div className="-mt-1.5 flex h-8 items-center justify-between text-[12.5px] text-muted-foreground">
        <span className="tabular">{ticked} of {items.length} ticked</span>
        <button
          type="button"
          onClick={() => onTickAll(!allOn)}
          className="relative rounded-full font-medium text-foreground after:absolute after:-inset-x-2.5 after:-inset-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {allOn ? 'Untick all' : 'Tick all'}
        </button>
      </div>
      <ul className="-mx-2">
        {items.slice(0, shown).map((item) => {
          const { when, extra, auto } = detail(item)
          const choice = choices[item.line]
          return (
            <ReadyRow
              key={item.line}
              item={item}
              include={choice.include}
              categoryId={choice.categoryId}
              categories={byKind[item.kind!]}
              when={when}
              extra={extra}
              auto={auto}
              onTick={onTick}
              onPick={onPick}
            />
          )
        })}
      </ul>
      {rest > 0 && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(rest, PAGE)} more
        </Button>
      )}
    </>
  )
}

const ReadyRow = memo(function ReadyRow({ item, include, categoryId, categories, when, extra, auto, onTick, onPick }: {
  item: ReviewItem
  include: boolean
  categoryId: string | null
  categories: ImportCategory[]
  onTick: (line: number, include: boolean) => void
  onPick: (line: number, categoryId: string) => void
} & RowDetail) {
  const category = categories.find((c) => c.id === categoryId)
  const faded = !include && 'opacity-[.62]'
  return (
    <li className="grid h-[58px] grid-cols-[36px_minmax(0,1fr)_auto] items-center rounded-[14px] pr-2 hover:bg-foreground/5">
      <label className="relative grid h-11 w-9 place-items-center">
        <input
          type="checkbox"
          aria-label={`Import ${item.name}`}
          checked={include}
          onChange={(e) => onTick(item.line, e.target.checked)}
          className="peer absolute inset-0 cursor-pointer opacity-0"
        />
        <span
          aria-hidden
          className="grid size-5 place-items-center rounded-[7px] border-[1.5px] border-foreground/45 text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card"
        >
          <Check className="size-3.5" strokeWidth={2.6} />
        </span>
      </label>
      <div className={cn('relative min-w-0 py-1 pr-2 pl-1', faded)}>
        <div className="flex items-center gap-1.5 text-[13.5px] leading-5 font-medium">
          {/* An icon and not a sentence, so the row keeps its height. */}
          {auto && <Wand2 role="img" aria-label={auto} className="size-[13px] shrink-0 text-muted-foreground" />}
          <span className="truncate">{item.name}</span>
        </div>
        <div className="flex items-center gap-[5px] text-[12px] leading-[17px] whitespace-nowrap text-muted-foreground">
          <CategoryDot color={category?.color} className="size-[7px]" />
          <span className="truncate">{category?.name}</span>
          <ChevronDown aria-hidden className="size-3 shrink-0" />
          {extra && <span className="tabular truncate">{extra}</span>}
        </div>
        {/* Over the name and the category, so both open the list and the target is 45px high. */}
        <CategoryMenu
          label={`Category for ${item.name}, now ${category?.name ?? 'none'}`}
          title={auto}
          categories={categories}
          value={categoryId}
          onPick={(id) => onPick(item.line, id)}
          className="absolute inset-y-0 right-1.5 left-0 cursor-pointer rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      </div>
      <div className={cn('tabular text-right whitespace-nowrap', faded)}>
        <div className={cn('text-[13.5px] leading-5', toneOf(item.type))}>{amountText(item.amount, item.currency)}</div>
        <div className="text-[12px] leading-[17px] text-muted-foreground">{when}</div>
      </div>
    </li>
  )
})
