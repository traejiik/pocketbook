'use client'

import { Toast } from '@base-ui/react/toast'
import { X } from 'lucide-react'
import { NoticeAmount, NoticeMark, NoticeTitle } from '@/components/bell/notice-parts'
import { QuestionAnswers } from '@/components/bell/QuestionAnswers'
import { Button } from '@/components/ui/button'
import type { NewNotice } from '@/lib/bell/types'

/**
 * The newest message, under the bell for a few seconds. It grows out of the bell and is
 * swiped away to the left. On phones the X is there for a screen reader or a keyboard only.
 */
export function BellToasts({ closing }: {
  /** Called before every press, swipe and key on a toast: if it closes now, the owner closed it. */
  closing: () => void
}) {
  const { toasts, close } = Toast.useToastManager<NewNotice>()

  return (
    <Toast.Portal>
      {/* Above an open sheet, which is z-50. */}
      <Toast.Viewport className="fixed inset-x-3.5 top-[calc(max(env(safe-area-inset-top),0.75rem)+4rem)] z-[60] outline-none md:top-[68px] md:right-7 md:left-auto md:w-[380px]">
        {toasts.map((toast) => {
          const notice = toast.data
          if (!notice) return null
          const asks = notice.kind === 'QUESTION'
          return (
            <Toast.Root
              key={toast.id}
              toast={toast}
              swipeDirection="left"
              onPointerUpCapture={closing}
              onClickCapture={closing}
              onKeyDownCapture={closing}
              // Esc is for the toast, not also for the sheet behind it.
              onKeyDown={(event) => { if (event.key === 'Escape') event.nativeEvent.stopImmediatePropagation() }}
              // A press leaves the focus in the field the owner was typing in.
              onMouseDown={(event) => event.preventDefault()}
              className="absolute top-0 right-0 z-[calc(10-var(--toast-index))] flex min-h-16 w-full origin-[calc(100%-64px)_-24px] [transform:translateX(var(--toast-swipe-movement-x))] flex-wrap items-center gap-3 rounded-[26px] bg-notice p-3 text-foreground shadow-pb-2 outline-none transition-[transform,opacity] duration-[320ms] ease-[cubic-bezier(.22,1,.36,1)] select-none focus-visible:ring-2 focus-visible:ring-ring data-ending-style:opacity-0 data-ending-style:duration-150 data-ending-style:data-[swipe-direction=left]:[transform:translateX(-110%)] data-ending-style:data-[swipe-direction=left]:duration-200 data-limited:opacity-0 data-starting-style:[transform:scale(.6)] data-starting-style:opacity-0 md:origin-[calc(100%-92px)_-20px]"
            >
              <NoticeMark notice={notice} />
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <Toast.Title className="text-sm font-medium"><NoticeTitle notice={notice} /></Toast.Title>
                <Toast.Description className="text-[12.5px] leading-[18px] text-notice-ink" />
              </div>
              {asks ? <QuestionAnswers id={notice.id} from="toast" /> : (
                <>
                  <NoticeAmount notice={notice} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Close"
                    onClick={() => close(toast.id)}
                    className="-my-0.5 -mr-1 -ml-1.5 text-notice-ink max-md:not-focus-visible:sr-only"
                  >
                    <X className="size-[18px]" />
                  </Button>
                </>
              )}
            </Toast.Root>
          )
        })}
      </Toast.Viewport>
    </Toast.Portal>
  )
}
