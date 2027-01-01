'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface DiscardGuardOptions {
  open: boolean
  /** Read at the moment of closing, so a form can answer from a ref or its own state. */
  isDirty: () => boolean
  onClose: () => void
}

/**
 * Asks before a sheet with unsaved input closes, however it is closed: a swipe, a tap
 * outside, Esc or the X. Cancelling the event is what makes a swiped sheet spring back
 * instead of leaving the screen. Render `dialog` inside the `Sheet`, so Esc and taps in
 * the question never reach the sheet behind it.
 */
export function useDiscardGuard({ open, isDirty, onClose }: DiscardGuardOptions): {
  onOpenChange: (next: boolean, details: { cancel: () => void }) => void
  dialog: ReactNode
} {
  const [asking, setAsking] = useState(false)
  // A save that finishes behind the question closes the sheet, and the question with it.
  if (asking && !open) setAsking(false)

  return {
    onOpenChange(next, details) {
      if (next) return
      if (!isDirty()) {
        onClose()
        return
      }
      details.cancel()
      setAsking(true)
    },
    dialog: (
      <Dialog open={asking && open} onOpenChange={setAsking}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Discard your changes?</DialogTitle>
            <DialogDescription>They have not been saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Keep editing</DialogClose>
            <Button variant="destructive" onClick={onClose}>Discard</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}
