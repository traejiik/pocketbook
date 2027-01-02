'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AskCard } from './AskCard'
import type { ImportReview } from './useImportReview'

const PAGE = 50

/** The questions still open, then what the import will remember. */
export function SortList({ review }: { review: ImportReview }) {
  const { asks, answered, remembered, categories } = review
  const [shown, setShown] = useState(PAGE)
  const root = useRef<HTMLDivElement>(null)

  // The card that held the focus is gone, so the one in its place takes it.
  useEffect(() => {
    if (!answered) return
    const cards = root.current?.querySelectorAll('[data-ask]')
    const card = cards?.[Math.min(answered.index, cards.length - 1)]
    const target = card ? card.querySelector('button') : root.current?.querySelector('[data-sorted]')
    if (target instanceof HTMLElement) target.focus()
  }, [answered])

  return (
    <div ref={root}>
      {asks.length > 0 ? (
        <ul className="space-y-2.5">
          {asks.slice(0, shown).map((ask) => (
            <AskCard
              key={ask.key}
              ask={ask}
              noun={review.noun}
              categories={categories}
              remember={review.remembers(ask)}
              onRemember={(on) => review.setRemember(ask, on)}
              onAccept={(category) => review.accept(ask, category)}
              onPick={(categoryId) => review.pick(ask, categoryId)}
              onCreate={() => review.create(ask)}
              creating={review.creating === ask.key}
              waiting={review.creating !== null}
              error={review.askError?.key === ask.key ? review.askError.message : undefined}
            />
          ))}
        </ul>
      ) : review.total > 0 ? (
        <div data-sorted tabIndex={-1} className="flex flex-col items-center gap-1 px-4 pt-9 pb-7 text-center outline-none">
          <span aria-hidden className="mb-2 grid size-12 place-items-center rounded-full bg-income/18 text-income">
            <Check className="size-[22px]" strokeWidth={2.4} />
          </span>
          <p className="text-[13.5px] leading-5 font-medium">Everything has a category</p>
          <p className="text-[12px] leading-[17px] text-muted-foreground">Check the list, then import.</p>
        </div>
      ) : (
        <p className="pt-9 text-center text-[13.5px] text-muted-foreground">There is nothing to sort in this file.</p>
      )}
      {asks.length > shown && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(asks.length - shown, PAGE)} more
        </Button>
      )}

      {Object.keys(remembered).length > 0 && (
        <section className="mt-3.5">
          <h3 className="text-[12.5px] leading-[18px] font-medium text-muted-foreground">Remembered when you import</h3>
          <ul>
            {Object.entries(remembered).map(([key, rule]) => (
              <li key={key} className="flex h-11 items-center justify-between gap-2 text-[13px]">
                <span className="truncate">{rule.pattern} → {categories.find((c) => c.id === rule.categoryId)?.name}</span>
                <Button variant="ghost" size="icon" className="-mr-3 text-muted-foreground" aria-label={`Don't remember ${rule.pattern}`} onClick={() => review.forget(key)}>
                  <X className="size-[15px]" />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
