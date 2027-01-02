import { cn } from '@/lib/utils'

/** The dot the menus put on Recurring, beside each rule it stands for. The rule's label says the day. */
export function SoonDot({ className }: { className?: string }) {
  return <i aria-hidden="true" data-soon className={cn('size-[7px] shrink-0 rounded-full bg-warning', className)} />
}
