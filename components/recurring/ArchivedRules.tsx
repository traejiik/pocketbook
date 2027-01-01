'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { Button } from '@/components/ui/button'
import { amountText, paidText, rhythmText } from '@/lib/recurring/rule-text'
import type { SerialisedRule } from '@/lib/recurring/view-model'
import { cn } from '@/lib/utils'

const isDone = (r: SerialisedRule) => r.installmentTotal !== null && (r.installmentPaid ?? 0) >= r.installmentTotal

/** Paused rules open for editing and come back with Restore. A finished plan can do neither. */
export function ArchivedRules({ rules, busy, onOpen, onRestore, startOpen = false }: {
  rules: SerialisedRule[]
  busy: boolean
  onOpen: (rule: SerialisedRule) => void
  onRestore: (rule: SerialisedRule) => void
  startOpen?: boolean
}) {
  const [open, setOpen] = useState(startOpen)
  const id = useId()
  if (rules.length === 0) return null
  const sorted = [...rules.filter((r) => !isDone(r)), ...rules.filter(isDone)]
  return (
    <section className="mt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 items-center gap-2 rounded-full pr-3.5 pl-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <ChevronDown aria-hidden className={cn('size-4 transition-transform motion-reduce:transition-none', !open && '-rotate-90')} />
        Archived · {rules.length}
      </button>
      {open && (
        <ul id={id} className="calm-card motion-swap mt-1.5 overflow-hidden">
          {sorted.map((rule) => {
            const done = isDone(rule)
            const state = `${rhythmText(rule)} · ${rule.category.name} · ${done ? paidText(rule) : 'paused'}`
            return (
              <li key={rule.id} className="relative flex min-h-16 items-center gap-3 border-t border-border/60 pr-3 pl-4 first:border-t-0 md:gap-3.5 md:pr-4 md:pl-6">
                <CategoryAvatar name={rule.category.name} color={rule.category.color} />
                <span className="min-w-0 flex-1">
                  {done ? <span className="block truncate text-[13.5px] leading-5 font-medium">{rule.name}</span> : (
                    <button
                      type="button"
                      onClick={() => onOpen(rule)}
                      // The whole row opens the rule. Restore sits above it.
                      className="block max-w-full truncate text-left text-[13.5px] leading-5 font-medium before:absolute before:inset-0 hover:before:bg-foreground/5 focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-ring/60 focus-visible:before:ring-inset"
                    >
                      {rule.name}
                    </button>
                  )}
                  <span className="block truncate text-[11.5px] leading-[17px] text-muted-foreground">{state}</span>
                </span>
                <span className="tabular text-[13.5px] whitespace-nowrap text-muted-foreground max-md:hidden">{amountText(rule)}</span>
                {done ? <span className="w-[92px] text-center text-[13px] font-medium text-income">Done</span> : (
                  <Button variant="secondary" disabled={busy} aria-label={`Restore ${rule.name}`} onClick={() => onRestore(rule)} className="relative w-[92px]">Restore</Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
