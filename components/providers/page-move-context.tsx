'use client'

import { createContext, startTransition, useCallback, useContext, useMemo, useOptimistic, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { placeholderFor, pathOf, type PlaceholderId } from '@/lib/page-move'

interface PageMove {
  /** The page on its way, from the tap until it lands. Null when none is. */
  opening: PlaceholderId | null
  /** The path of the page on its way, or else of the one shown. Menus and titles go by this. */
  at: string
  /** Opens an address. Every link and menu that leads to another page goes through here. */
  go: (href: string) => void
}

const PageMoveContext = createContext<PageMove>({
  opening: null,
  at: '/',
  go: (href) => window.location.assign(href),
})

export const usePageMove = () => useContext(PageMoveContext)

/**
 * Knows which page is opening from the first tap. React drops the optimistic path in the
 * same step as the page lands, and also when the move fails or another tap replaces it, so
 * nothing here has to be undone.
 */
export function PageMoveProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [next, setNext] = useOptimistic<string | null>(null)

  const go = useCallback((href: string) => {
    startTransition(() => {
      setNext(pathOf(href))
      router.push(href)
    })
  }, [router, setNext])

  const value = useMemo(() => {
    const opening = next === null ? null : placeholderFor(pathname, next)
    return { opening, at: opening && next ? next : pathname, go }
  }, [next, pathname, go])

  return <PageMoveContext value={value}>{children}</PageMoveContext>
}
