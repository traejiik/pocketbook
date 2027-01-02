import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { PageLink } from '@/components/shell/PageLink'
import { cn } from '@/lib/utils'

/** One row of a Dashboard list: a card of its own. */
export const DASHBOARD_ROW = 'calm-card flex h-[68px] items-center gap-3 px-4'

/** A titled list on the Dashboard. The title sits on the page and every row is a card. */
export function DashboardSection({ title, sub, href, link, className, children }: {
  title: string
  sub: ReactNode
  href: string
  link: string
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={title} className={cn('min-w-0', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-[1.45] tracking-[-0.015em]">{title}</h2>
          <p className="tabular mt-0.5 text-[12px] leading-normal text-muted-foreground">{sub}</p>
        </div>
        <PageLink
          href={href}
          aria-label={`${link}: ${title}`}
          className="relative inline-flex shrink-0 items-center gap-1 py-1 text-[12px] text-muted-foreground transition-colors after:absolute after:-inset-x-2 after:-inset-y-2.5 hover:text-foreground"
        >
          {link}
          <ChevronRight className="size-3" aria-hidden="true" />
        </PageLink>
      </div>
      {children}
    </section>
  )
}

export function DashboardEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="calm-card mt-3 flex min-h-[168px] flex-col items-center justify-center gap-3.5 p-5 text-center">
      <p className="text-[13.5px] leading-normal text-muted-foreground">{children}</p>
      {action}
    </div>
  )
}
