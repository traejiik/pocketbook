'use client'

import { useState, useTransition } from 'react'
import { Download } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { downloadCsv } from '@/lib/download-csv'
import { fmtDate, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import { exportTransactionsCsv, type ExportRange } from '@/server-actions/export'
import { FormError } from '@/components/ui/form-error'
import { settle } from '@/lib/settle'
import { notify } from '@/lib/ui-notify'

type Scope = 'month' | 'range' | 'all'

const SCOPES: { label: string; value: Scope }[] = [
  { label: 'This month', value: 'month' },
  { label: 'Date range', value: 'range' },
  { label: 'All time', value: 'all' },
]

/** First and last day of a `YYYY-MM` month as `YYYY-MM-DD`. */
function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

/** The dates a range starts with: the month, up to today. */
export function initialRange(month: string, today: string): { from: string; to: string } {
  const { from, to } = monthBounds(month)
  return { from, to: to < today ? to : today }
}

/** What to export. Mounted when its frame opens, so it always starts at the month on the page. */
export function ExportForm({ month, onDone, raised = false }: {
  /** The month on the page, `YYYY-MM`. */
  month: string
  onDone: () => void
  /** On the popover's raised surface, where the picker's own track is too light for its text. */
  raised?: boolean
}) {
  const [scope, setScope] = useState<Scope>('month')
  const [{ from, to }, setRange] = useState(() => initialRange(month, todayIso()))
  const [problem, setProblem] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const wrongOrder = scope === 'range' && from > to
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

  function submit() {
    const range: ExportRange = scope === 'all' ? { all: true } : scope === 'month' ? monthBounds(month) : { from, to }
    setProblem(null)
    startTransition(async () => {
      const result = await settle(exportTransactionsCsv(range))
      if ('error' in result) {
        setProblem(result.error)
        return
      }
      if (result.count === 0) {
        setProblem(scope === 'all' ? 'There are no transactions yet.' : 'No transactions in that range.')
        return
      }
      downloadCsv(result.filename, result.csv)
      notify.success(`Exported ${result.count} transaction${result.count === 1 ? '' : 's'}.`)
      onDone()
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        fullWidth
        size="lg"
        value={scope}
        onChange={(next) => { setScope(next); setProblem(null) }}
        options={SCOPES}
        className={cn('desk:[&>button]:h-[26px] desk:[&>button]:text-[12px]', raised && 'bg-raised-track')}
      />
      {scope === 'range' ? (
        <div>
          <div className="flex gap-2 max-[359px]:flex-col">
            <DateField label="From" value={from} raised={raised} onChange={(from) => { setRange({ from, to }); setProblem(null) }} />
            <DateField label="To" value={to} raised={raised} invalid={wrongOrder} onChange={(to) => { setRange({ from, to }); setProblem(null) }} />
          </div>
          {wrongOrder && (
            <p id="export-order" role="alert" className="mt-2 text-[12.5px] text-destructive">
              The start date must be on or before the end date.
            </p>
          )}
        </div>
      ) : (
        <p className="flex min-h-11 items-center text-[13.5px] text-muted-foreground desk:min-h-10">
          {scope === 'month' ? `Every transaction in ${monthLabel}.` : 'Your whole ledger, oldest first.'}
        </p>
      )}
      <FormError>{problem}</FormError>
      <Button type="button" size="sheet" onClick={submit} disabled={isPending || wrongOrder} className="w-full">
        <Download />
        {isPending ? 'Preparing' : 'Download CSV'}
      </Button>
    </div>
  )
}

function DateField({ label, value, onChange, raised, invalid = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  raised: boolean
  invalid?: boolean
}) {
  return (
    <DatePicker
      value={value}
      onChange={onChange}
      aria-invalid={invalid}
      aria-describedby={invalid ? 'export-order' : undefined}
      display={<><span className="text-muted-foreground">{label}</span> <span className="tabular">{fmtDate(value)}</span></>}
      className={cn(
        'h-11 min-w-0 flex-1 rounded-[12px] px-3 text-[13.5px] max-[359px]:flex-none desk:h-10 [&>svg]:hidden',
        raised && 'border-raised-line dark:bg-transparent',
      )}
    />
  )
}

const TRIGGER = buttonVariants({ variant: 'surface' })

function TriggerLabel() {
  return <><Download className="size-3.5" />Export CSV</>
}

/** From tablets up: export opens under its button, and the button closes it again. */
export function ExportPopover({ month, className }: { month: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(TRIGGER, className)}><TriggerLabel /></PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[360px] gap-3 rounded-[28px] bg-raised p-5 shadow-pb-3 ring-raised-line duration-[180ms] max-md:hidden">
        <PopoverTitle className="text-[18px] leading-[26px] font-semibold tracking-[-0.015em]">Export transactions</PopoverTitle>
        <ExportForm raised month={month} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}

/** On phones: the same form as a sheet. */
export function ExportSheet({ month, className }: { month: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={cn(TRIGGER, className)}>
        <TriggerLabel />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom">
          <SheetHeader title="Export transactions" />
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+28px)]">
            <ExportForm month={month} onDone={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
