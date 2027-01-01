'use client'

import { useState, type Ref } from 'react'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { QuestionPanel } from '@/components/ui/question-panel'
import { cn } from '@/lib/utils'

/** What still uses a category: "3 transactions and 1 recurring rule", or null. */
function usageText({ txCount, ruleCount }: CategoryRow): string | null {
  const parts = [
    txCount > 0 && `${txCount} transaction${txCount === 1 ? '' : 's'}`,
    ruleCount > 0 && `${ruleCount} recurring rule${ruleCount === 1 ? '' : 's'}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' and ') : null
}

/** Asks about deleting a category, and where what uses it should go. */
export function DeleteCategory({ category, categories, pending, onKeep, onDelete, keepRef }: {
  category: CategoryRow
  categories: CategoryRow[]
  pending: boolean
  onKeep: () => void
  onDelete: (replacementId?: string) => void
  keepRef?: Ref<HTMLButtonElement>
}) {
  const [moveTo, setMoveTo] = useState('')
  const usage = usageText(category)
  // Only the same kind: a row's type and its category's kind have to agree.
  const choices = usage ? categories.filter((c) => c.kind === category.kind && c.id !== category.id) : []
  const stuck = !!usage && choices.length === 0

  const question = stuck ? `It has ${usage}. Add another ${category.kind.toLowerCase()} category to move them to first.`
    : usage ? `Where should its ${usage} go?`
    : 'It has no transactions. This cannot be undone.'

  return (
    <QuestionPanel
      title={`Delete ${category.name}?`}
      description={!stuck && category.rules.length > 0 ? `${question} Its auto-file rules go too.` : question}
      pending={pending}
      confirmDisabled={!!usage && !choices.some((c) => c.id === moveTo)}
      onKeep={onKeep}
      onConfirm={stuck ? undefined : () => onDelete(usage ? moveTo : undefined)}
      keepRef={keepRef}
    >
      {choices.length > 0 && (
        <div
          role="group"
          aria-label="Move them to"
          className="-mx-1 mt-2.5 flex max-h-[min(234px,40dvh)] flex-wrap gap-2 overflow-y-auto overscroll-contain p-1 py-[5px]"
        >
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === moveTo}
              disabled={pending}
              onClick={() => setMoveTo(c.id === moveTo ? '' : c.id)}
              className={cn(
                'relative inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-[13px] text-[13px] transition-colors before:absolute before:inset-x-0 before:-inset-y-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                c.id === moveTo ? 'border-foreground bg-foreground text-background' : 'border-foreground/18 hover:bg-foreground/8',
              )}
            >
              <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: c.color }} />{c.name}
            </button>
          ))}
        </div>
      )}
    </QuestionPanel>
  )
}
