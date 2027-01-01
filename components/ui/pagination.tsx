import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Previous and next around "Page 1 of 3", over pages held in the browser. Renders
 * nothing for a single page, so a list can always include it.
 */
export function PaginationControls({ page, totalPages, onChange, className }: {
  page: number
  totalPages: number
  onChange: (page: number) => void
  className?: string
}) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Pages" className={cn('flex items-center justify-center gap-3.5 text-[13px] text-muted-foreground', className)}>
      <Button type="button" variant="surface" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-[18px]" aria-hidden="true" />
      </Button>
      <span className="tabular">Page {page} of {totalPages}</span>
      <Button type="button" variant="surface" size="icon" aria-label="Next page" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        <ChevronRight className="size-[18px]" aria-hidden="true" />
      </Button>
    </nav>
  )
}
