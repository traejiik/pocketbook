'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * The one search input. `value` comes from the address, which follows a key press a
 * moment later, so a controlled input would drop letters typed in between. The browser
 * keeps the text instead, and `value` is written in only while nobody is typing.
 */
export function SearchField({ value, onValue, label, placeholder, hint, inputRef, onKeyDown, className, inputClassName }: {
  value: string
  onValue: (v: string) => void
  label: string
  placeholder: string
  /** Shown at the end while the field is empty, where the clear button goes. */
  hint?: ReactNode
  inputRef?: React.RefObject<HTMLInputElement | null>
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  className?: string
  inputClassName?: string
}) {
  const own = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? own

  // Back and Forward change the search too, even with the cursor in the field.
  const wentBack = useRef(false)
  useEffect(() => {
    const mark = () => { wentBack.current = true }
    window.addEventListener('popstate', mark)
    return () => window.removeEventListener('popstate', mark)
  }, [])

  useEffect(() => {
    const input = ref.current
    if (input && (wentBack.current || document.activeElement !== input)) input.value = value
    wentBack.current = false
  }, [ref, value])

  return (
    <label className={cn('flex cursor-text items-center gap-2.5 border', className)}>
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <input
        ref={ref}
        defaultValue={value}
        onChange={(e) => {
          wentBack.current = false
          onValue(e.target.value)
        }}
        onKeyDown={onKeyDown}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        className={cn('min-w-0 flex-1 bg-transparent outline-none', inputClassName)}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            if (ref.current) ref.current.value = ''
            onValue('')
            ref.current?.focus()
          }}
          className="relative -mr-2 flex size-9 shrink-0 items-center justify-center rounded-full after:absolute after:-inset-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : hint}
    </label>
  )
}
