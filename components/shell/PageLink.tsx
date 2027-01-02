'use client'

import type { ComponentProps } from 'react'
import Link from 'next/link'
import { usePageMove } from '@/components/providers/page-move-context'

/**
 * A link to another page of the app. It tells the frame where it leads, so the menu and the
 * title move at the tap and a slow page shows its placeholder. `onNavigate` is not called for
 * a click that opens a new tab or window, so those stay the browser's.
 */
export function PageLink({ href, ...props }: Omit<ComponentProps<typeof Link>, 'href' | 'onNavigate'> & { href: string }) {
  const { go } = usePageMove()
  return (
    <Link
      href={href}
      onNavigate={(e) => {
        e.preventDefault()
        go(href)
      }}
      {...props}
    />
  )
}
