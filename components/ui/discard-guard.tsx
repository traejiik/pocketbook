'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QuestionPanel } from '@/components/ui/question-panel'
import { closeAttempt, type Question } from '@/lib/forms/close-attempt'

interface DiscardGuardOptions {
  open: boolean
  /** Read at the moment of closing, so a form can answer from a ref or its own state. */
  isDirty: () => boolean
  onClose: () => void
  /** A delete is running: nothing closes until it answers. */
  busy?: boolean
  /** The question the sheet opens with. */
  startWith?: Question | null
}

export interface SheetGuard {
  /** The question showing in place of the footer. The fields are `inert` meanwhile. */
  asking: Question | null
  /** Ask about deleting. The button that does carries `data-question-trigger`. */
  ask: () => void
  /** Back to the form. */
  keep: () => void
  discard: () => void
  onOpenChange: (next: boolean, details: { reason: string; cancel: () => void }) => void
}

/**
 * Holds the question a sheet is asking, and asks before one with unsaved input closes,
 * however it is closed: a swipe, a tap outside, Esc or the X. Cancelling the event is
 * what makes a swiped sheet spring back instead of leaving the screen.
 */
export function useDiscardGuard({ open, isDirty, onClose, busy = false, startWith = null }: DiscardGuardOptions): SheetGuard {
  const [asking, setAsking] = useState(startWith)
  const [wasOpen, setWasOpen] = useState(open)
  // Reset on opening and not on closing, so the panel holds still while the sheet leaves.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setAsking(startWith)
  }

  const lastFocus = useRef<Element | null>(null)
  const returning = useRef(false)
  useEffect(() => {
    if (asking || !returning.current) return
    returning.current = false
    const last = lastFocus.current
    // The bin that asked was taken out with the footer, so the new one stands in for it.
    const target = last instanceof HTMLElement && last.isConnected && last !== document.body
      ? last
      : document.querySelector<HTMLElement>('[data-slot="sheet-content"] [data-question-trigger]')
    target?.focus()
  }, [asking])

  function start(question: Question) {
    if (!asking) lastFocus.current = document.activeElement
    setAsking(question)
  }
  function keep() {
    returning.current = true
    setAsking(null)
  }

  return {
    asking,
    ask: () => start('delete'),
    keep,
    discard: onClose,
    onOpenChange(next, details) {
      if (next) return
      const result = closeAttempt({ reason: details.reason, asking, dirty: isDirty(), busy })
      if (result === 'close') {
        onClose()
        return
      }
      details.cancel()
      if (result === 'ask') start('discard')
      if (result === 'back') keep()
    },
  }
}

/** A sheet's footer, or the question in its place. `question` is the one about deleting. */
export function SheetQuestion({ guard, question, children }: {
  guard: SheetGuard
  question?: ReactNode
  children: ReactNode
}) {
  if (guard.asking === 'discard') {
    return (
      <QuestionPanel
        key="discard"
        title="Discard your changes?"
        description="They have not been saved."
        keepLabel="Keep editing"
        confirmLabel="Discard"
        onKeep={guard.keep}
        onConfirm={guard.discard}
      />
    )
  }
  return guard.asking === 'delete' && question ? question : children
}
