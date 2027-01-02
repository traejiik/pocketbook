'use client'

import { useState, type ComponentProps, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Switch } from '@/components/ui/switch'
import { notify } from '@/lib/ui-notify'
import { cn } from '@/lib/utils'

// What every Settings page is built from. Rows draw the line above themselves, and
// only under another row, so a field or a note after them needs nothing.
export const SETTINGS_ROW = 'flex min-h-[60px] w-full items-center gap-3 border-border/60 py-2 text-left [[data-row]+&]:border-t'

/** One card. `dim` is for the cards around an open question. */
export function SettingsCard({ title, dim = false, className, children }: {
  title?: string
  dim?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section
      inert={dim}
      className={cn('calm-card min-w-0 px-5 pb-3 transition-opacity motion-reduce:transition-none', title ? 'pt-[18px]' : 'pt-3', dim && 'opacity-32', className)}
    >
      {title && <h2 className="text-[13px] font-medium leading-5 text-muted-foreground [overflow-wrap:anywhere]">{title}</h2>}
      {children}
    </section>
  )
}

function RowText({ id, label, sub, tone, htmlFor }: { id?: string; label: ReactNode; sub?: ReactNode; tone?: 'danger'; htmlFor?: string }) {
  const Name = htmlFor ? 'label' : 'span'
  return (
    <span className="min-w-0 flex-1">
      <Name id={id && `${id}-label`} htmlFor={htmlFor} className={cn('block text-[14.5px] font-medium leading-5 [overflow-wrap:anywhere]', tone === 'danger' && 'text-destructive')}>{label}</Name>
      {sub && <span id={id && `${id}-sub`} className="tabular block text-[13px] leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">{sub}</span>}
    </span>
  )
}

const VALUE = 'tabular max-w-[46%] shrink-0 truncate text-right text-sm leading-5 md:max-w-[60%]'

/** Opens a page inside the section. */
export function LinkRow({ href, label, sub, value }: { href: string; label: string; sub?: ReactNode; value?: ReactNode }) {
  return (
    <Link
      data-row
      href={href}
      transitionTypes={['section-forward']}
      className={cn(SETTINGS_ROW, 'group/row rounded-[4px] outline-hidden focus-visible:ring-2 focus-visible:ring-ring/60')}
    >
      <RowText label={label} sub={sub} />
      {value !== undefined && <span className={VALUE}>{value}</span>}
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/row:text-foreground" />
    </Link>
  )
}

export function InfoRow({ label, sub, value, tone }: { label: string; sub?: ReactNode; value: ReactNode; tone?: 'success' | 'danger' }) {
  return (
    <div data-row className={SETTINGS_ROW}>
      <RowText label={label} sub={sub} />
      <span className={cn(VALUE, tone === 'danger' && 'text-destructive', tone === 'success' && 'text-success')}>{value}</span>
    </div>
  )
}

export function SwitchRow({ id, label, sub, checked, disabled = false, onChange }: {
  id: string
  label: string
  sub?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div data-row className={SETTINGS_ROW}>
      <RowText id={id} htmlFor={id} label={label} sub={sub} />
      <Switch id={id} size="lg" aria-describedby={sub ? `${id}-sub` : undefined} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  )
}

/** A row with a choice of a few words. `stack` puts it under the label on phones. */
export function PickRow<T extends string | number>({ label, sub, options, value, disabled, stack = false, onChange }: {
  label: string
  sub?: ReactNode
  options: { label: string; value: T }[]
  value: T
  disabled?: boolean
  stack?: boolean
  onChange: (value: T) => void
}) {
  return (
    <div data-row className={cn(SETTINGS_ROW, stack && 'max-md:flex-col max-md:items-stretch')}>
      <RowText label={label} sub={sub} />
      <Segmented label={label} size="lg" options={options} value={value} disabled={disabled} onChange={onChange} className={stack ? 'max-md:flex max-md:[&>button]:flex-1' : undefined} />
    </div>
  )
}

/** A row with its own button. Screen readers hear the row's name with it. */
export function ActionRow({ id, label, sub, action, pending = false, disabled = false, onPress, tone = 'plain' }: {
  id: string
  label: string
  sub?: ReactNode
  action: string
  pending?: boolean
  disabled?: boolean
  onPress: () => void
  tone?: 'plain' | 'danger'
}) {
  return (
    <div data-row className={SETTINGS_ROW}>
      <RowText id={id} label={label} sub={sub} tone={tone === 'danger' ? 'danger' : undefined} />
      <Button
        id={id}
        type="button"
        variant="secondary"
        aria-labelledby={`${id}-label ${id}`}
        aria-describedby={sub ? `${id}-sub` : undefined}
        disabled={pending || disabled}
        onClick={onPress}
        className={tone === 'danger' ? 'text-destructive' : undefined}
      >
        {action}
      </Button>
    </div>
  )
}

/** The look of a field here. `SettingsField` already has it. */
export const SETTINGS_INPUT = 'h-12 rounded-[14px] border-transparent bg-foreground/8 px-4 text-base sm:text-base dark:bg-foreground/8'

/** A name over a 48px field. `children` replaces the input with something else. */
export function SettingsField({ id, label, error, hint, className, children, ...input }: {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  children?: ReactNode
} & Omit<ComponentProps<'input'>, 'id' | 'children'>) {
  const about = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={cn('min-w-0 pt-2 pb-2.5', className)}>
      <label id={`${id}-label`} htmlFor={id} className="mb-1.5 block text-[13.5px] font-medium leading-5">{label}</label>
      {children ?? (
        <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={about} className={SETTINGS_INPUT} {...input} />
      )}
      {error
        ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] leading-[18px] text-destructive">{error}</p>
        : hint && <p id={`${id}-hint`} className="mt-1.5 text-[13px] leading-[18px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** One of several: a real radio button, so the arrow keys work. Put them in a `role="radiogroup"`. */
export function RadioRow({ name, value, label, sub, checked, disabled, onChange }: {
  name: string
  value: string
  label: string
  sub?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <label data-row className={cn(SETTINGS_ROW, 'cursor-pointer rounded-[4px] has-focus-visible:ring-2 has-focus-visible:ring-ring/60')}>
      <input id={`${name}-${value}`} type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onChange(value)} className="peer sr-only" />
      <span aria-hidden="true" className="flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 border-foreground/40 after:size-3 after:rounded-full peer-checked:after:bg-primary" />
      <RowText label={label} sub={sub} />
    </label>
  )
}

export function CardNote({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('tabular py-2 text-[13.5px] leading-5 text-pretty text-muted-foreground', className)} {...props} />
}

/** Something to copy out of the app, whole. `label` names it above. */
export function CopyRow({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      notify.error('Not copied', { detail: 'Select it and copy it by hand.' })
    }
  }
  return (
    <div data-row className={SETTINGS_ROW}>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-[18px] text-muted-foreground">{label}</span>
        <code className="mono block text-[13.5px] leading-5 break-all select-all">{value}</code>
      </span>
      <Button type="button" variant="secondary" aria-label={`${copied ? 'Copied' : 'Copy'} ${copyLabel}`} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
    </div>
  )
}

/** A card's buttons, on the right. `left` is the one that takes something away. */
export function SettingsButtons({ left, children }: { left?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-2 py-2">
      {left && <div className="mr-auto">{left}</div>}
      {children}
    </div>
  )
}
