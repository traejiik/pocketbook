import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { amountWidth, Figure, Line, nameWidth, nothing, ROW } from '@/components/placeholders/parts'
import { PageTop } from '@/components/shell/PageTop'
import { Button } from '@/components/ui/button'
import { MonthTitle } from '@/components/ui/month-picker'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { monthName } from '@/lib/dashboard/months'
import { cn } from '@/lib/utils'

const TYPES = ['All', 'Income', 'Expenses', 'Savings'].map((label) => ({ label, value: label }))
/** Rows under each day: 20 under 14 days. */
const DAYS = [2, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2, 1, 2, 1]
const TABLE_DAY = 'grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 px-6'
const TABLE_ROW = 'grid grid-cols-[32px_minmax(0,1fr)_124px_124px] items-center gap-3 desk:grid-cols-[minmax(0,1fr)_130px_124px_14px] desk:max-wide:grid-cols-[minmax(0,1fr)_130px_124px_104px_14px] min-[87.5rem]:grid-cols-[minmax(0,1fr)_130px_124px_104px_14px]'
const CONVERTED = 'hidden desk:max-wide:flex min-[87.5rem]:flex'
const MONTH_BUTTON = 'relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--top-field)]'
const DETAIL = 'text-[13px] leading-5 text-[var(--top-sub)]'

const rowsOf = (day: number) => Array.from({ length: DAYS[day] }, (_, i) => day * 2 + i)

export function TransactionsPlaceholder({ today, anchor }: { today: string; anchor: string }) {
  const month = today.slice(0, 7)
  const name = monthName(month)
  const short = name.slice(0, 3)
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  return (
    <>
      <PageTop tone="blue">
        <div className="mx-auto grid max-w-[1320px] grid-cols-[auto_minmax(0,1fr)] gap-x-6 px-5 pt-2 pb-[54px] md:grid-cols-[290px_auto_minmax(0,1fr)] md:gap-x-7 md:px-7 md:pt-5 md:pb-8 wide:grid-cols-[400px_auto_minmax(0,1fr)] wide:gap-x-14">
          <div className="col-span-2 mb-[18px] flex items-center justify-between md:col-span-1 md:row-span-3 md:row-start-2 md:mb-0 md:gap-2 wide:gap-3.5">
            <span className={cn(MONTH_BUTTON, 'md:max-wide:size-8')}><ChevronLeft className="size-5" /></span>
            <h2 className="min-w-0 text-[24px] font-medium leading-[1.1] tracking-[-0.045em] wide:text-[34px]"><span className="flex items-center gap-1 px-1.5 py-1 wide:px-2.5"><MonthTitle title={name} /></span></h2>
            <span className={cn(MONTH_BUTTON, 'opacity-35 md:max-wide:size-8')}><ChevronRight className="size-5" /></span>
          </div>
          <div className={cn(DETAIL, 'col-start-1 row-start-2 md:col-start-2 wide:min-w-[216px]')}>Net</div>
          <div className="col-start-1 row-start-3 self-baseline [--fig:27px] md:col-start-2 md:[--fig:30px] wide:[--fig:40px]"><Figure tone="ink" /></div>
          <Line h={20} w={104} tone="ink" bar={10} className="col-start-1 row-start-4 mt-1 md:col-start-2" />
          <div className={cn(DETAIL, 'col-start-2 row-start-2 md:col-start-3')}>Net Trend</div>
          <div className="relative col-start-2 row-start-3 mt-1 h-8 min-w-0 self-baseline md:col-start-3 md:h-9 wide:h-11"><Skeleton tone="ink" className="h-full rounded-xl" /></div>
          <div className="tabular col-start-2 row-start-4 mt-1 flex justify-between text-[11.5px] leading-5 text-[var(--top-sub)] md:col-start-3">
            <span>1 {short}</span>
            <span>{length} {short}</span>
          </div>
        </div>
      </PageTop>

      <div className="relative bg-background max-md:-mt-[30px] max-md:rounded-t-[30px]">
        <div className="mx-auto max-w-[1320px] px-5 pt-[26px] pb-9 md:px-7 md:pt-7">
          <div className="mb-2.5 flex h-[52px] items-center gap-2 md:mb-3">
            <Segmented size="xl" options={TYPES} value="All" onChange={nothing} className="max-desk:flex max-desk:min-w-0 max-desk:flex-1 max-desk:[&>button]:flex-1" />
            <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-full bg-card md:size-11 desk:hidden', 'md:max-desk:-order-1')}><Search className="size-[18px]" /></span>
            <Button variant="surface" className="ml-auto max-md:hidden"><Download className="size-3.5" />Export CSV</Button>
          </div>
          <div className="grid items-start wide:grid-cols-[minmax(0,1fr)_300px] wide:gap-8">
            <div className="min-w-0">
              <Table anchor={anchor} />
              <List />
              <Button variant="surface" className="mt-4 w-full md:hidden"><Download className="size-3.5" />Export CSV</Button>
            </div>
            <section className="calm-card p-2 sticky top-5 hidden wide:block">
              <h2 className="px-3.5 pt-2.5 pb-2 text-[14px] font-semibold leading-5">Spending by category</h2>
              {Array.from({ length: 11 }, (_, i) => (
                <div key={i} className={cn('flex h-[46px] w-full items-center gap-2.5 rounded-[18px] px-3.5 text-left text-[13px] font-medium', i === 0 && 'bg-secondary')}>
                  {i === 0
                    ? <><i className="size-2 shrink-0 rounded-full bg-foreground" />All categories</>
                    : <><Skeleton className="size-2 shrink-0 rounded-full" /><Line h={20} w={nameWidth(i)} /></>}
                  <Line h={20} w={amountWidth(i)} className="ml-auto shrink-0" />
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
    </>
  )
}

/** From tablets up. */
function Table({ anchor }: { anchor: string }) {
  return (
    <div className="calm-card overflow-hidden hidden md:block">
      <div className={cn(TABLE_DAY, 'h-11 items-center text-[12px] text-muted-foreground')}>
        <span>Date</span>
        <div className={TABLE_ROW}>
          <span className="desk:hidden" />
          <span>Description</span>
          <span>Category</span>
          <span className="text-right">Amount</span>
          <span className={cn(CONVERTED, 'justify-end')}>In {anchor}</span>
          <span className="hidden desk:block" />
        </div>
      </div>
      {DAYS.map((_, day) => (
        <div key={day} className={cn(TABLE_DAY, 'border-t border-border')}>
          <div className="flex h-14 items-center gap-1.5 desk:h-12"><Skeleton className="h-5 w-6" /><Skeleton className="h-2.5 w-7 rounded-full" /></div>
          <div className="min-w-0 divide-y divide-border/60">
            {rowsOf(day).map((i) => (
              <div key={i} {...ROW} className={cn(TABLE_ROW, 'h-14 desk:h-12')}>
                <Skeleton className="size-8 rounded-full desk:hidden" />
                <Line h={20} w={nameWidth(i)} />
                <Line h={20} w={nameWidth(i + 3) - 12} bar={10} />
                <Line h={20} w={amountWidth(i)} className="justify-end" />
                <span className={cn(CONVERTED, 'items-center justify-end')}><Skeleton className="h-2.5 w-[62px] rounded-full" /></span>
                <ChevronRight className="hidden size-3.5 text-muted-foreground desk:block" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** On phones: the same 20 rows, so only the table's are counted. */
function List() {
  return (
    <div className="calm-card overflow-hidden md:hidden">
      {DAYS.map((_, day) => (
        <div key={day}>
          <div className="tabular flex h-10 items-center justify-between bg-foreground/9 px-4 text-[12px] text-muted-foreground dark:bg-secondary/60">
            <span className="flex items-center gap-1.5"><Skeleton className="h-4 w-5" /><Skeleton className="h-2.5 w-7 rounded-full" /></span>
            <Skeleton className="h-2.5 w-10 rounded-full" />
          </div>
          <div className="divide-y divide-border/60">
            {rowsOf(day).map((i) => (
              <div key={i} className="grid h-[60px] w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-4 text-left">
                <Skeleton className="size-9 rounded-full" />
                <span className="min-w-0">
                  <Line h={20} w={nameWidth(i)} />
                  <Line h={17} w={nameWidth(i + 3) - 12} bar={9} />
                </span>
                <Line h={20} w={amountWidth(i)} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
