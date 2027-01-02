import { ChevronRight, PiggyBank, Sparkles } from 'lucide-react'
import { DASHBOARD_ROW, DashboardSection } from '@/components/dashboard/DashboardSection'
import { amountWidth, Figure, Line, lineWidth, nameWidth, ROW, TwoLines } from '@/components/placeholders/parts'
import { PageTop } from '@/components/shell/PageTop'
import { Skeleton } from '@/components/ui/skeleton'
import { monthName } from '@/lib/dashboard/months'
import { shiftMonthKey } from '@/lib/format'
import { cn } from '@/lib/utils'

const FIGURES = [
  { label: 'Income', tone: '--income' },
  { label: 'Expenses', tone: '--expense' },
  { label: 'Net', tone: '--income' },
  { label: 'Savings', tone: '--savings' },
]
const FIVE = [0, 1, 2, 3, 4]

export function DashboardPlaceholder({ today }: { today: string }) {
  const current = today.slice(0, 7)
  const months = Array.from({ length: 6 }, (_, i) => shiftMonthKey(current, i - 5))
  return (
    <>
      <PageTop tone="green">
        <div className="mx-auto grid max-w-[1320px] gap-5 px-5 pt-3 pb-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-end md:gap-x-6 md:px-7 md:pt-5 md:pb-8 desk:gap-x-10">
          <div className="min-w-0 max-md:text-center">
            <div className="text-[15px] leading-normal text-[var(--top-sub)]">Balance</div>
            <div className="mt-1.5 mb-4 [--fig:52px] md:mt-2.5 md:mb-5 md:[--fig:46px] desk:[--fig:60px] wide:[--fig:84px]">
              <Figure tone="ink" em={5.2} />
            </div>
            <Skeleton tone="ink" className="inline-flex h-8 w-44 items-center rounded-full text-[13px]">{'\u00a0'}</Skeleton>
          </div>
          <div className="min-w-0">
            <div className="flex justify-center gap-[18px] text-[12.5px] leading-5 text-[var(--top-sub)] md:justify-end">
              <span className="flex items-center gap-[7px]"><i className="size-2.5 rounded-[3px] bg-[var(--top-ink)]" />Income</span>
              <span className="flex items-center gap-[7px]"><i className="top-expense size-2.5 rounded-[3px]" />Expenses</span>
            </div>
            <div className="mt-2 grid grid-cols-6 gap-0.5 md:gap-1.5">
              {months.map((m) => (
                <div key={m} className={cn('min-w-0 rounded-[18px] pt-2.5 pb-2 text-center', m === current && 'bg-[var(--top-field)]')}>
                  <span className="flex h-[122px] items-end justify-center">
                    <Skeleton tone="ink" className="h-24 w-[30px] max-w-[62%] rounded-[9px_9px_2px_2px] md:w-[38px]" />
                  </span>
                  <span className="mt-[3px] flex h-20 items-start justify-center">
                    <Skeleton tone="ink" className="h-[62px] w-[30px] max-w-[62%] rounded-[2px_2px_9px_9px] md:w-[38px]" />
                  </span>
                  <span className={cn('mt-2 block text-[12.5px] leading-[18px]', m === current ? 'font-semibold' : 'opacity-85')}>{monthName(m).slice(0, 3)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </PageTop>

      <div className="relative bg-background max-md:-mt-[30px] max-md:rounded-t-[30px]">
        <div className="mx-auto max-w-[1320px] px-5 pt-[26px] pb-9 md:px-7 md:pt-7">
          <div className="grid grid-cols-2 gap-y-6 md:grid-cols-4">
            {FIGURES.map((f, i) => (
              <div
                key={f.label}
                className={cn(
                  'min-w-0 border-border max-md:pl-5 md:px-4 md:py-1 desk:px-6',
                  i === 0 ? 'md:pl-0 desk:pl-0' : 'md:border-l',
                  i % 2 === 0 ? 'max-md:pl-0' : 'max-md:border-l',
                )}
              >
                <div className="flex items-center gap-2 text-[13px] leading-5 text-muted-foreground">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: `hsl(var(${f.tone}))` }} />
                  {f.label}
                </div>
                <div className="mt-2 mb-3 flex h-[35px] items-center [--fig:26px] md:[--fig:24px] desk:[--fig:26px] wide:[--fig:32px]"><Figure /></div>
                <Skeleton className="inline-flex h-6 w-24 items-center rounded-full text-[11.5px] leading-tight">{'\u00a0'}</Skeleton>
              </div>
            ))}
          </div>

          <div className="mt-8 grid grid-cols-12 gap-x-5 gap-y-7">
            <DashboardSection title="Spending Breakdown" sub={monthName(current)} href="/categories" link="See all" className="col-span-12 wide:col-span-4">
              <ul className="mt-3 grid gap-2 md:max-wide:grid-cols-2">
                {FIVE.map((i) => <Row key={i} i={i} picture="size-12 rounded-full" className="min-w-0 md:max-wide:first:col-span-2" />)}
              </ul>
            </DashboardSection>
            <DashboardSection
              title="Upcoming renewals"
              sub={<>Next 30 days · <Skeleton className="inline-block h-[9px] w-[72px] rounded-full" /></>}
              href="/recurring"
              link="View all"
              className="col-span-12 md:col-span-6 wide:col-span-4"
            >
              <ul className="mt-3 grid gap-2">
                {FIVE.map((i) => <Row key={i} i={i} picture="size-9 rounded-[10px]" className={i >= 4 ? 'hidden md:flex' : undefined} />)}
              </ul>
            </DashboardSection>
            <DashboardSection title="Recent activity" sub="Latest transactions" href="/transactions" link="View all" className="col-span-12 md:col-span-6 wide:col-span-4">
              <ul className="mt-3 grid gap-2">
                {FIVE.map((i) => <Row key={i} i={i} picture="size-9 rounded-full" className={i >= 4 ? 'hidden md:flex' : undefined} />)}
              </ul>
            </DashboardSection>

            <div className={cn('calm-card flex min-h-[72px] flex-wrap items-center gap-3.5 px-5 py-[18px] md:flex-nowrap md:px-6', 'col-span-12 wide:col-span-8')}>
              <PiggyBank className="size-5 shrink-0 text-savings" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] whitespace-nowrap">Total saved</h2>
              <Line h={28.6} w={116} bar={18} className="max-md:ml-auto" />
              <Skeleton className="h-2.5 min-w-[60px] flex-1 rounded-full max-md:basis-full" />
            </div>
            <div className={cn('calm-card flex min-h-[72px] items-center gap-2.5 px-5 py-[18px] md:px-6', 'col-span-12 wide:col-span-4')}>
              <Sparkles className="size-[18px] shrink-0 text-primary" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em]">Insights</h2>
              <Line h={18} w={78} bar={9} className="ml-auto" />
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function Row({ i, picture, className }: { i: number; picture: string; className?: string }) {
  return (
    <li {...ROW} className={cn(DASHBOARD_ROW, className)}>
      <Skeleton className={cn('shrink-0', picture)} />
      <TwoLines top={20.25} sub={18} widths={[nameWidth(i), lineWidth(i)]} />
      <Line h={20} w={amountWidth(i)} className="shrink-0" />
    </li>
  )
}
