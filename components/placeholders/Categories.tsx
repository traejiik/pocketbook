import { ArrowDown, Minus, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { amountWidth, Figure, Line, lineWidth, nameWidth, ROW, TwoLines } from '@/components/placeholders/parts'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const HEADER = 'flex h-16 w-full shrink-0 scroll-mt-24 items-center gap-2.5 rounded-[18px] px-2 text-left md:px-3 wide:h-[84px] wide:px-2'
const CARD = 'calm-card relative flex min-w-0 flex-col overflow-hidden p-2.5 wide:basis-[176px]'
const ICON = 'flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground'

export function CategoriesPlaceholder() {
  return (
    <div className="mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      <div className="flex flex-col gap-2.5 md:gap-3 wide:h-[680px] wide:flex-row">
        <section className={cn(CARD, 'wide:grow')}>
          <div className={cn(HEADER, 'bg-tile text-tile-foreground')}>
            <Sign icon={Minus} className="bg-card text-expense" />
            <span className="min-w-0 flex-1"><b className="block truncate text-base leading-5 font-medium">Expenses</b><Line h={20} w={86} tone="ink" bar={10} /></span>
            <span className="shrink-0 pr-1.5 text-right whitespace-nowrap">
              <span className="flex h-7 items-center justify-end [--fig:23px] md:[--fig:26px] wide:h-10 wide:[--fig:36px]"><Figure tone="ink" /></span>
              <span className="block text-[12.5px] leading-4">Last 3 months</span>
            </span>
          </div>
          <ul className="pt-2">
            {Array.from({ length: 9 }, (_, i) => (
              <li key={i} {...ROW} className="relative flex h-14 items-center gap-3 rounded-[18px] pl-3.5 md:h-[54px] md:pl-5">
                <Skeleton className="size-9 shrink-0 rounded-xl" />
                <TwoLines top={20} sub={18} widths={[nameWidth(i), lineWidth(i) - 24]} />
                <Line h={20} w={amountWidth(i) + 12} className="shrink-0 md:pr-2" />
                <span className="-ml-1.5 flex shrink-0 md:gap-1">
                  <span className={ICON}><Pencil className="size-4" /></span>
                  <span className={cn(ICON, 'max-md:hidden')}><Trash2 className="size-4" /></span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[24px] border-[1.5px] border-dashed border-foreground/26 px-4 text-[13.5px] font-medium whitespace-nowrap text-muted-foreground">
            <Plus className="size-[18px] shrink-0" />New expense category
          </div>
        </section>
        <Closed title="Income" icon={Plus} tone="text-income" swatches={2} />
        <Closed title="Savings" icon={ArrowDown} tone="text-savings" swatches={3} />
      </div>

      <ul className="mt-2.5 grid gap-2.5 md:mt-3 md:gap-3 md:grid-cols-2 md:max-wide:[&>li:last-child]:col-span-2 wide:grid-cols-3">
        <Highlight title="Most Used">
          <Entry i={0} />
          <span className="flex w-[136px] shrink-0 flex-row-reverse flex-wrap-reverse content-start gap-1">
            {Array.from({ length: 14 }, (_, i) => <Skeleton key={i} className="size-4 rounded-full" />)}
          </span>
        </Highlight>
        {/* This one says "More" or "Less", so its name is not known yet. */}
        <Highlight>
          <Entry i={1} />
          <span className="grid w-[112px] shrink-0 gap-1.5 wide:w-[136px]">
            {['60%', '100%'].map((width) => (
              <span key={width} className="flex items-center gap-2"><Line h={16} w={32} bar={9} className="shrink-0" /><span className="min-w-0 flex-1"><Skeleton className="h-3.5 rounded-full" style={{ width }} /></span></span>
            ))}
          </span>
        </Highlight>
        <Highlight title="Unchanged Every Month"><Entry i={2} /><Entry i={3} /></Highlight>
      </ul>
    </div>
  )
}

function Sign({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', className)}><Icon className="size-[18px]" strokeWidth={2.5} /></span>
}

function Closed({ title, icon, tone, swatches }: { title: string; icon: LucideIcon; tone: string; swatches: number }) {
  return (
    <section className={CARD}>
      <div className={HEADER}>
        <Sign icon={icon} className={cn(tone, 'bg-[color-mix(in_srgb,currentColor_16%,transparent)]')} />
        <span className="min-w-0 flex-1"><b className="block truncate text-base leading-5 font-medium">{title}</b><Line h={20} w={80} bar={10} /></span>
      </div>
      <div className="absolute top-[25px] right-[18px] flex gap-1 wide:top-auto wide:right-auto wide:bottom-[18px] wide:left-[18px] wide:flex-col">
        {Array.from({ length: swatches }, (_, i) => <Skeleton key={i} className="size-[34px] rounded-xl wide:size-[42px] wide:rounded-[14px]" />)}
      </div>
    </section>
  )
}

function Highlight({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <li className="calm-card min-w-0 px-5 pt-[18px] pb-5">
      {title ? <h2 className="text-[13px] leading-4 font-medium">{title}</h2> : <Line h={16} w={156} />}
      <div className="mt-3 flex min-h-10 min-w-0 items-center justify-between gap-3">{children}</div>
    </li>
  )
}

function Entry({ i }: { i: number }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <Skeleton className="size-10 shrink-0 rounded-[14px]" />
      <TwoLines top={20} sub={20} widths={[nameWidth(i) - 20, amountWidth(i)]} />
    </div>
  )
}
