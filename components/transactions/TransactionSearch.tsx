'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Search } from 'lucide-react'
import { SearchField } from '@/components/transactions/SearchField'
import { cn } from '@/lib/utils'

/** How long the layer takes to leave; matches the 220ms transitions below. */
const LEAVE_MS = 220

/** Search covers the loaded month only, by description, category name or note. */
export function searchHint(monthName: string): string {
  return `Type to search ${monthName} by description, category or note`
}

interface SearchProps {
  query: string
  onValue: (query: string) => void
  monthName: string
  /** The rows the search leaves, or why there are none. */
  results: ReactNode
  count: number
  /** The row the search takes the place of; it says where the search button goes. */
  controls: (searchButton: ReactNode) => ReactNode
  children: ReactNode
}

/**
 * Search on phones and tablets, where the header has none: the field takes the toolbar's
 * place, and the results float over the blurred page. Cancel puts everything back and
 * clears the search. It opens by its button only, so a desktop never finds the page
 * behind it out of reach.
 */
export function TransactionSearch(props: SearchProps) {
  const { onValue } = props
  const [mounted, setMounted] = useState(false)
  const [shown, setShown] = useState(false)
  // What was on the layer when it closed: the query is cleared at once, and without this
  // the results would change under the eye while they fade.
  const [leaving, setLeaving] = useState<ReactNode>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => stopTimer, [])

  const open = () => {
    stopTimer()
    // Commit first: the field refuses focus until it is reachable, and iOS raises the
    // keyboard only when focus comes during the tap. `starting:` below draws the entrance.
    flushSync(() => {
      setLeaving(null)
      setMounted(true)
      setShown(true)
    })
    inputRef.current?.focus({ preventScroll: true })
  }

  const close = () => {
    stopTimer()
    // Commit first: the toolbar has to be reachable again before focus can go to it.
    flushSync(() => {
      setLeaving(<SearchLayer {...props} />)
      setShown(false)
    })
    buttonRef.current?.focus()
    onValue('')
    timer.current = setTimeout(() => {
      setMounted(false)
      setLeaving(null)
    }, LEAVE_MS)
  }

  return (
    <SearchFrame
      {...props}
      mounted={mounted}
      shown={shown}
      layer={leaving ?? <SearchLayer {...props} />}
      onOpen={open}
      onClose={close}
      inputRef={inputRef}
      buttonRef={buttonRef}
    />
  )
}

function SearchLayer({ query, results, count, monthName }: Pick<SearchProps, 'query' | 'results' | 'count' | 'monthName'>) {
  if (!query.trim()) return (
    <p className="mx-auto mt-4 w-fit rounded-[20px] bg-card px-4 py-2.5 text-center text-[13px] leading-5 shadow-pb-2">
      {searchHint(monthName)}
    </p>
  )
  return (
    <>
      <div className="[&>.calm-card]:shadow-pb-2">{results}</div>
      {count > 0 && (
        <p className="tabular mx-1 mt-3 text-[12px] leading-[18px] text-muted-foreground" aria-live="polite">
          {count} {count === 1 ? 'result' : 'results'}
        </p>
      )}
    </>
  )
}

/** Both states of the search, with no state of its own. */
export function SearchFrame({
  query, onValue, monthName, controls, children, mounted, shown, layer, onOpen, onClose, inputRef, buttonRef,
}: Omit<SearchProps, 'results' | 'count'> & {
  mounted: boolean
  shown: boolean
  layer: ReactNode
  onOpen: () => void
  onClose: () => void
  inputRef?: React.RefObject<HTMLInputElement | null>
  buttonRef?: React.Ref<HTMLButtonElement>
}) {
  const moves = 'transition-[opacity,translate,filter] duration-[220ms] ease-[cubic-bezier(0.25,0.46,0.45,0.94)] motion-reduce:translate-none motion-reduce:blur-none motion-reduce:transition-opacity'
  return (
    <>
      <div className="mb-2.5 grid md:mb-3 [&>*]:[grid-area:1/1]">
        <div data-part="controls" className={cn('min-w-0', moves, shown && '-translate-x-2.5 opacity-0')} inert={shown}>
          {controls(
            <button
              ref={buttonRef}
              type="button"
              aria-label="Search transactions"
              onClick={onOpen}
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-card transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-11 desk:hidden"
            >
              <Search className="size-[18px]" aria-hidden="true" />
            </button>,
          )}
        </div>
        {mounted && (
          <div
            data-part="field"
            className={cn('flex h-[52px] min-w-0 items-center gap-2', moves, 'starting:translate-x-2.5 starting:opacity-0', !shown && 'translate-x-2.5 opacity-0')}
            inert={!shown}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return
              e.preventDefault()
              onClose()
            }}
          >
            <SearchField
              value={query}
              onValue={onValue}
              inputRef={inputRef}
              label={`Search ${monthName} by description, category or note`}
              placeholder="Search transactions…"
              className="h-12 min-w-0 flex-1 rounded-full border-ring/70 bg-card px-[18px] text-muted-foreground"
              inputClassName="text-[16px] text-foreground placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={onClose}
              className="h-12 shrink-0 rounded-full px-2.5 text-[14px] font-medium text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* One grid cell for both, so results longer than the page make it longer. */}
      <div className="grid [&>*]:[grid-area:1/1]">
        <div data-part="page" className={cn('min-w-0', moves, shown && 'pointer-events-none opacity-40 blur-[3px] select-none')} inert={shown}>
          {children}
        </div>
        {mounted && (
          <div data-part="layer" className={cn('z-10 min-w-0', moves, 'starting:-translate-y-2 starting:opacity-0', !shown && '-translate-y-2 opacity-0')} inert={!shown}>
            {layer}
          </div>
        )}
      </div>
    </>
  )
}
