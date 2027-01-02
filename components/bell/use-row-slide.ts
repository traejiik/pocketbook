'use client'

import { useEffect, useRef, type PointerEvent } from 'react'

/** How far a row slides to uncover its two buttons. */
export const SLIDE = 128
/** Past the buttons it gives a little, and no more. */
const LIMIT = SLIDE + 12

/**
 * Slides a row with a finger. A mouse or trackpad is left alone, because it gets the
 * buttons on the row itself. The row follows the finger without a render.
 */
export function useRowSlide(open: boolean, onOpenChange: (open: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; at: number; moving: boolean } | null>(null)

  const place = (x: number) => { if (ref.current) ref.current.style.transform = x ? `translateX(${x}px)` : '' }
  useEffect(() => place(open ? -SLIDE : 0), [open])

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return
    drag.current = { x: event.clientX, y: event.clientY, at: open ? -SLIDE : 0, moving: false }
  }

  function onPointerMove(event: PointerEvent) {
    const from = drag.current
    if (!from || !ref.current) return
    const dx = event.clientX - from.x
    if (!from.moving) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - from.y)) return
      from.moving = true
      ref.current.setPointerCapture(event.pointerId)
      ref.current.style.transition = 'none'
    }
    from.at = Math.max(-LIMIT, Math.min(0, (open ? -SLIDE : 0) + dx))
    place(from.at)
  }

  function end(next: boolean) {
    drag.current = null
    if (ref.current) ref.current.style.transition = ''
    place(next ? -SLIDE : 0)
    if (next !== open) onOpenChange(next)
  }

  return {
    ref,
    onPointerDown,
    onPointerMove,
    onPointerUp() {
      const from = drag.current
      // A tap closes an open row.
      if (from) end(from.moving && from.at < -SLIDE / 2)
    },
    // The browser took over to scroll.
    onPointerCancel() {
      if (drag.current) end(open)
    },
  }
}
