import type { ReactNode } from 'react'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import type { CategoryHighlights as Highlights } from '@/lib/categories/overview'
import type { CheckPoint } from '@/lib/checkpoints'
import { monthName } from '@/lib/dashboard/months'
import { fmtAnchor, fmtSigned } from '@/lib/format'
import { cn } from '@/lib/utils'

/** What fits beside an entry, in two rows of large dots or three of small ones. The number is always exact. */
const LARGE_DOTS = 14
const MOST_DOTS = 30

function when({ month, parts }: CheckPoint): string {
  return parts === 3 ? `in ${monthName(month)}` : `by ${parts * 10} ${monthName(month)}`
}

/** What stands out among expenses. Cards that have nothing to say are left out, and the others share the row. */
export function CategoryHighlights({ highlights: { used, unusual, steady }, anchor }: { highlights: Highlights; anchor: string }) {
  const cards = Number(used !== null) + Number(unusual !== null) + Number(steady.length > 0)
  if (cards === 0) return null
  return (
    <ul
      aria-label="Highlights"
      className={cn(
        'mt-2.5 grid gap-2.5 md:mt-3 md:gap-3',
        cards > 1 && 'md:grid-cols-2',
        cards === 3 && 'md:max-wide:[&>li:last-child]:col-span-2 wide:grid-cols-3',
      )}
    >
      {used && (
        <Card title="Most Used">
          <Entry category={used.category}>{used.count} times</Entry>
          <span aria-hidden="true" className="flex max-w-[136px] shrink-0 flex-row-reverse flex-wrap-reverse content-start gap-1">
            {Array.from({ length: Math.min(used.count, MOST_DOTS) }, (_, i) => (
              <i key={i} data-dot className={cn('rounded-full', used.count > LARGE_DOTS ? 'size-2.5' : 'size-4')} style={{ background: used.category.color }} />
            ))}
          </span>
        </Card>
      )}
      {unusual && (
        <Card title={`${unusual.now > unusual.usual ? 'More' : 'Less'} than usual ${when(unusual.point)}`}>
          <Entry category={unusual.category}>{fmtSigned(unusual.now - unusual.usual, anchor)}</Entry>
          <span role="img" aria-label={`Usually ${fmtAnchor(unusual.usual, anchor)}, this time ${fmtAnchor(unusual.now, anchor)}`} className="grid w-[112px] shrink-0 gap-1.5 wide:w-[136px]">
            {[['Usual', unusual.usual], [monthName(unusual.point.month).slice(0, 3), unusual.now]].map(([label, amount], i) => (
              <span key={label} className="flex items-center gap-2 text-[12.5px] leading-4 text-muted-foreground">
                <span className="w-8 shrink-0">{label}</span>
                <span className="min-w-0 flex-1">
                  <i
                    className={cn('block h-3.5 min-w-3.5 rounded-full', i === 0 && 'opacity-35')}
                    style={{ background: unusual.category.color, width: `${(Number(amount) / Math.max(unusual.usual, unusual.now)) * 100}%` }}
                  />
                </span>
              </span>
            ))}
          </span>
        </Card>
      )}
      {steady.length > 0 && (
        <Card title="Unchanged Every Month">
          {steady.map((s) => <Entry key={s.category.id} category={s.category}>{s.exact ? '' : '≈ '}{fmtAnchor(s.each, anchor)}</Entry>)}
        </Card>
      )}
    </ul>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="calm-card min-w-0 px-5 pt-[18px] pb-5">
      <h2 className="text-[13px] leading-4 font-medium">{title}</h2>
      <div className="mt-3 flex min-h-10 min-w-0 items-center justify-between gap-3">{children}</div>
    </li>
  )
}

function Entry({ category, children }: { category: CategoryRow; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <CategoryAvatar solid name={category.name} color={category.color} size={40} className="rounded-[14px]" />
      <div className="min-w-0">
        <div className="truncate text-[13px] leading-5 font-medium">{category.name}</div>
        <div className="tabular text-[15.5px] leading-5 font-semibold tracking-[-0.02em] whitespace-nowrap">{children}</div>
      </div>
    </div>
  )
}
