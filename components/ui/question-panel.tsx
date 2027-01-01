'use client'

import { useEffect, useId, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface QuestionProps {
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
}

/** The coloured box: what is asked, and the safe answer first, with the focus. */
function Question({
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
  tone = 'danger',
  className,
  ...box
}: QuestionProps & { tone?: 'danger' | 'plain' } & Pick<React.ComponentProps<'div'>, 'ref' | 'className' | 'onKeyDown'>) {
  const id = useId()
  const keep = useRef<HTMLButtonElement>(null)
  useImperativeHandle(keepRef, () => keep.current!)
  // No scrolling: a sheet may still be sliding in, and the page would jump to it.
  // Again after a write that failed, because a button loses the focus when it is off.
  useEffect(() => {
    if (!pending) keep.current?.focus({ preventScroll: true })
  }, [pending])

  return (
    <div
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      className={cn('motion-rise rounded-[26px] px-[18px] pt-[18px] pb-4', tone === 'plain' ? 'bg-question-plain' : 'bg-question', className)}
      {...box}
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
          <Button type="button" variant={tone === 'plain' ? 'default' : 'destructive'} size="sheet" disabled={pending || confirmDisabled} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </div>
  )
}

/** A question asked where the action is, in place of a sheet's footer. On a short screen it scrolls. */
export function QuestionPanel(props: QuestionProps) {
  return (
    <div className="min-h-0 shrink overflow-y-auto overscroll-contain px-3 pt-1 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <Question {...props} />
    </div>
  )
}

/**
 * The same question on a page, in place of the card that asked or right under it. The
 * other cards are dimmed by the page. Esc is the safe answer.
 */
export function QuestionCard({ returnTo, orTo, ...props }: QuestionProps & {
  tone?: 'danger' | 'plain'
  /** Id of the control that asked. It gets the focus back. */
  returnTo: string
  /** Gets it instead when a yes took that control away. */
  orTo?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' })
    return () => {
      // The control may be drawn again only after this is gone.
      requestAnimationFrame(() => (document.getElementById(returnTo) ?? (orTo ? document.getElementById(orTo) : null))?.focus())
    }
  }, [returnTo, orTo])

  return (
    <Question
      {...props}
      ref={box}
      // Above the phone's tab bar.
      className="scroll-my-3 max-md:scroll-mb-[calc(env(safe-area-inset-bottom)+104px)]"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || props.pending) return
        event.stopPropagation()
        props.onKeep()
      }}
    />
  )
}
