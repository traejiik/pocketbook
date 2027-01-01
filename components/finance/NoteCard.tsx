import type { ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

/** A card on the page that needs a look: a warning sign, a sentence and what to do about it. */
export function NoteCard({ children, actions, className }: { children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('calm-card flex flex-wrap items-center gap-x-3 gap-y-2 px-[18px] py-3.5 text-[13px] leading-normal text-muted-foreground', className)}>
      <div className="flex min-w-0 flex-1 gap-3">
        <TriangleAlert className="mt-px size-[18px] shrink-0 text-warning-ink" aria-hidden="true" />
        <p className="min-w-0">{children}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-md:w-full">{actions}</div>}
    </div>
  )
}
