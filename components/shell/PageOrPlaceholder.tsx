'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { usePageMove } from '@/components/providers/page-move-context'
import { useThemeColor } from '@/lib/hooks/use-theme-color'
import { PLACEHOLDER_AFTER_MS, type PlaceholderId } from '@/lib/page-move'
import { titleForPath } from '@/components/shell/nav'
import { settingsPlace } from '@/lib/settings/place'
import { cn } from '@/lib/utils'

/**
 * The page, or the placeholder of the one that is opening once that has taken 200 ms.
 *
 * This is in place of `loading.tsx`: React keeps a fallback up for at least 300 ms, which
 * would hold back every page that is ready sooner. The old page stays mounted but hidden,
 * so it is back as it was if the move fails.
 */
export function PageOrPlaceholder({ render, children }: {
  render: (id: PlaceholderId, path: string) => ReactNode
  children: ReactNode
}) {
  const { opening, at } = usePageMove()
  const pathname = usePathname()
  const [late, setLate] = useState<string | null>(null)
  // The page whose placeholder was up. It is there already, so it does not rise into place.
  const [drawn, setDrawn] = useState<string | null>(null)
  useEffect(() => setDrawn((path) => (path === pathname ? path : null)), [pathname])

  useEffect(() => {
    if (!opening) return
    const timer = setTimeout(() => {
      setLate(at)
      setDrawn(at)
      // The new page starts at its top, as it will when it lands.
      window.scrollTo(0, 0)
      document.getElementById('main-content')?.scrollTo(0, 0)
    }, PLACEHOLDER_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setLate(null)
    }
  }, [opening, at])

  const shown = opening !== null && late === at ? opening : null
  useThemeColor(shown)

  return (
    <>
      <p role="status" className="sr-only">
        {shown && `Opening ${settingsPlace(at)?.title ?? titleForPath(at)}`}
      </p>
      {shown && render(shown, at)}
      <div hidden={shown !== null} className={shown ? undefined : cn('contents', drawn === pathname && 'page-arrived')}>{children}</div>
    </>
  )
}
