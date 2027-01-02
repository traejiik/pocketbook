import type { ReactNode } from 'react'
import type { CategoryRow } from '@/components/categories/CategoryForm'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import type { CategoryHighlights as Highlights } from '@/lib/categories/overview'
import type { CheckPoint } from '@/lib/checkpoints'
import { monthName } from '@/lib/dashboard/months'
import { fmtAnchor, fmtSigned } from '@/lib/format'
import { cn } from '@/lib/utils'

/** More dots than this do not fit. The number beside them is always exact. */
const MOST_DOTS = 36
const TALLEST = 56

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
          <span aria-hidden="true" className="flex w-[136px] shrink-0 flex-row-reverse flex-wrap-reverse content-start gap-1">
            {Array.from({ length: Math.min(used.count, MOST_DOTS) }, (_, i) => (
              <i key={i} data-dot className="size-2.5 rounded-full" style={{ background: used.category.color }} />
            ))}
          </span>
        </Card>
      )}
      {unusual && (
        <Card title={`${unusual.now > unusual.usual ? 'More' : 'Less'} than usual ${when(unusual.point)}`}>
          <Entry category={unusual.category}>{fmtSigned(unusual.now - unusual.usual, anchor)}</Entry>
          <span role="img" aria-label={`Usually ${fmtAnchor(unusual.usual, anchor)}, this time ${fmtAnchor(unusual.now, anchor)}`} className="flex shrink-0 items-end gap-1.5">
            {[['Usual', unusual.usual], [monthName(unusual.point.month).slice(0, 3), unusual.now]].map(([label, amount], i) => (
              <span key={label} className="w-10 text-center text-[12.5px] leading-4 text-muted-foreground">
                <i
                  className={cn('mb-1.5 block rounded-[10px]', i === 0 && 'opacity-35')}
                  style={{ background: unusual.category.color, height: Math.max(3, (Number(amount) / Math.max(unusual.usual, unusual.now)) * TALLEST) }}
                />
                {label}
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
    <li className="calm-card flex min-h-32 min-w-0 flex-col justify-between gap-3 p-5">
      <h2 className="text-[13px] leading-4 font-medium">{title}</h2>
      <div className="flex min-w-0 items-end justify-between gap-3">{children}</div>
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
