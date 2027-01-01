import { cn } from '@/lib/utils'

/** The model new notes are written with. */
export function ModelTag({ model, className }: { model: string; className?: string }) {
  return (
    <span className={cn('mono h-[26px] min-w-0 truncate rounded-lg border border-border px-[9px] text-xs leading-6 font-medium text-muted-foreground', className)}>
      <span className="sr-only">Model in use: </span>
      {model}
    </span>
  )
}
