'use client'

import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

const BUTTON = 'grid h-10 w-10 shrink-0 place-items-center rounded-[8px] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 disabled:hover:text-muted-foreground xl:h-8 xl:w-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

/**
 * − number +, where the number can also be typed. Only a whole number inside the
 * range ever reaches `onChange`, so `value` is always valid; leaving the field
 * drops anything else.
 */
export function Stepper({ label, value, min, max, onChange, className }: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  className?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function step(by: number) {
    setDraft(null)
    onChange(Math.min(max, Math.max(min, value + by)))
  }

  return (
    <div role="group" aria-label={label} className={cn('flex w-[116px] shrink-0 items-center rounded-[11px] bg-secondary p-[3px] xl:w-[104px]', className)}>
      <button type="button" aria-label="Less" disabled={value <= min} onClick={() => step(-1)} className={BUTTON}>
        <Minus className="size-[15px]" aria-hidden />
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        value={draft ?? String(value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const text = e.target.value.replace(/\D/g, '').slice(0, String(max).length)
          setDraft(text)
          const next = Number(text)
          if (text && next >= min && next <= max) onChange(next)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          step(e.key === 'ArrowUp' ? 1 : -1)
        }}
        className="tabular h-8 min-w-0 flex-1 rounded-[6px] bg-transparent text-center text-base font-medium outline-hidden focus-visible:ring-2 focus-visible:ring-ring/60 sm:text-[13.5px]"
      />
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => step(1)} className={BUTTON}>
        <Plus className="size-[15px]" aria-hidden />
      </button>
    </div>
  )
}
