'use client'

import type { ReactNode } from 'react'
import { useThemeColor } from '@/lib/hooks/use-theme-color'
import { cn } from '@/lib/utils'

export type TopTone = 'green' | 'orange' | 'blue'

/**
 * The coloured area a page starts with. It runs the full width and up behind the header:
 * the shell finds `data-top` with `:has()` and takes the header's colours from it
 * (`globals.css`, "Coloured tops"). Use it as a page's first element, and do not animate
 * it in, or a gap opens under the header. Inside it, colours are `var(--top-ink)`,
 * `var(--top-sub)`, `var(--top-field)` and `var(--top-line)`.
 *
 * On phones the page goes on in a sheet that overlaps the top by 30px, so leave that much
 * empty at the bottom.
 */
export function PageTop({ tone, children, className }: { tone: TopTone; children: ReactNode; className?: string }) {
  useThemeColor(tone)
  return (
    <div data-top={tone} className={cn('page-top md:rounded-bl-[32px]', className)}>
      {children}
    </div>
  )
}
