'use client'

import { useEffect, useId, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { Button } from '@/components/ui/button'

/**
 * A question asked where the action is, in place of a sheet's footer. The safe answer
 * comes first and has the focus. On a short screen the whole panel scrolls.
 */
export function QuestionPanel({
  title,
  description,
  children,
  keepLabel = 'Keep it',
  confirmLabel = 'Delete',
  confirmDisabled = false,
  pending = false,
  onKeep,
  onConfirm,
  keepRef,
}: {
  title: string
  description: ReactNode
  /** What has to be chosen first. */
  children?: ReactNode
  keepLabel?: string
  confirmLabel?: string
  confirmDisabled?: boolean
  pending?: boolean
  onKeep: () => void
  /** Left out when the answer can only be no. */
  onConfirm?: () => void
  keepRef?: Ref<HTMLButtonElement>
}) {
  const id = useId()
  const keep = useRef<HTMLButtonElement>(null)
  useImperativeHandle(keepRef, () => keep.current!)
  // No scrolling: the sheet may still be sliding in, and the page would jump to it.
  // Again after a write that failed, because a button loses the focus when it is off.
  useEffect(() => {
    if (!pending) keep.current?.focus({ preventScroll: true })
  }, [pending])

  return (
    <div className="min-h-0 shrink overflow-y-auto overscroll-contain px-3 pt-1 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div
        role="alertdialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        className="motion-rise rounded-[26px] bg-question px-[18px] pt-[18px] pb-4"
      >
        <h2 id={`${id}-title`} className="text-[18px] leading-[26px] font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{title}</h2>
        <p id={`${id}-text`} className="mt-0.5 text-[13.5px] leading-5 text-pretty text-question-ink">{description}</p>
        {children}
        <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2">
          <Button
            ref={keep}
            type="button"
            variant="secondary"
            size="sheet"
            disabled={pending}
            onClick={onKeep}
            className="bg-question-button hover:bg-foreground/15"
          >
            {keepLabel}
          </Button>
          {onConfirm && (
            <Button type="button" variant="destructive" size="sheet" disabled={pending || confirmDisabled} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
