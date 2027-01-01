'use client'

import { type ComponentProps, type ReactNode, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** A name over a 52px field, for sign-in and setup. 16px text, so iOS does not zoom in on it. */
export function AuthField({ id, label, error, hint, mono, reveal, type, className, ...input }: {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  mono?: boolean
  /** Adds the eye button to a password. */
  reveal?: boolean
} & Omit<ComponentProps<'input'>, 'id'>) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium leading-[18px]">{label}</label>
      <div className="relative">
        <Input
          id={id}
          type={reveal && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn('h-[52px] rounded-[16px] border-foreground/20 bg-foreground/6 px-[18px] text-base sm:text-base focus-visible:aria-invalid:ring-destructive/40 dark:bg-foreground/6', mono && 'mono tracking-[.04em]', reveal && 'pr-[52px]')}
          {...input}
        />
        {reveal && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-controls={id}
            className="absolute top-1 right-1 grid size-11 place-items-center rounded-[14px] text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Icon className="size-5" strokeWidth={1.8} aria-hidden />
          </button>
        )}
      </div>
      {error
        ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13.5px] font-medium leading-5 text-destructive">{error}</p>
        : hint && <div id={`${id}-hint`} className="mt-2.5 text-[13px] leading-[18px] text-pretty text-muted-foreground">{hint}</div>}
    </div>
  )
}
