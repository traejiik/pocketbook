import { Button } from '@/components/ui/button'

/** In place of the ledger: a month with nothing in it, or filters that leave nothing. */
export function LedgerEmpty({ monthName, anyInMonth, onShowAll, showAll = 'Show everything' }: {
  monthName: string
  anyInMonth: boolean
  onShowAll?: () => void
  showAll?: string
}) {
  return (
    <div className="calm-card flex min-h-[168px] flex-col items-center justify-center gap-3.5 p-5 text-center">
      <p className="text-[13.5px] leading-normal text-muted-foreground">
        {anyInMonth ? 'No transactions match.' : `Nothing logged in ${monthName} yet.`}
      </p>
      {anyInMonth && onShowAll && <Button type="button" variant="secondary" onClick={onShowAll}>{showAll}</Button>}
    </div>
  )
}
