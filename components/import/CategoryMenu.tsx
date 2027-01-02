'use client'

import type { ReactNode } from 'react'
import { Select as SelectPrimitive } from '@base-ui/react/select'
import { Select, SelectContent, SelectItem } from '@/components/ui/select'
import type { ImportCategory } from '@/server-actions/import'

/** A category's colour, wherever a review names one. */
export function CategoryDot({ color, className = 'size-2' }: { color: string | undefined; className?: string }) {
  return <span aria-hidden className={`${className} shrink-0 rounded-full`} style={{ background: color }} />
}

/** The list of categories behind a card's or a row's own button. `children` is what the button shows. */
export function CategoryMenu({ label, title, categories, value, onPick, disabled, className, children }: {
  label: string
  title?: string
  categories: ImportCategory[]
  value: string | null
  onPick: (categoryId: string) => void
  disabled?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <Select value={value} onValueChange={(next) => next && onPick(next)} disabled={disabled}>
      <SelectPrimitive.Trigger aria-label={label} title={title} className={className}>{children}</SelectPrimitive.Trigger>
      <SelectContent alignItemWithTrigger={false} className="min-w-48 rounded-[18px] p-1">
        {categories.map((c) => (
          <SelectItem key={c.id} value={c.id} className="min-h-11 rounded-[14px] pl-3 xl:min-h-9">
            <CategoryDot color={c.color} className="size-2 self-center" />
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
