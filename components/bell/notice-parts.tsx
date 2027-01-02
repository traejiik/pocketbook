import { Check, CircleAlert, Wand2, type LucideIcon } from 'lucide-react'
import type { NewNotice, NoticeKind } from '@/lib/bell/types'
import { hexToRgba, initials } from '@/lib/colors'
import { fmtCur } from '@/lib/format'
import type { TxType } from '@/lib/transactions/type'
import { cn } from '@/lib/utils'

/** What a toast and a row in the panel are both made of. `quiet` is a read one: no colour. */
interface PartProps {
  notice: NewNotice
  quiet?: boolean
}

const ICONS: Record<NoticeKind, [LucideIcon, string]> = {
  ADDED: [Check, 'bg-income/18 text-income'],
  DONE: [Check, 'bg-income/18 text-income'],
  QUESTION: [Wand2, 'bg-primary/18 text-primary'],
  ERROR: [CircleAlert, 'bg-destructive/18 text-destructive'],
}

export const MARK = 'flex size-10 shrink-0 items-center justify-center rounded-full'
const QUIET = 'bg-muted-foreground/18 text-notice-ink'

/** The category's letters for something added, an icon for the rest. */
export function NoticeMark({ notice: { kind, category }, quiet = false }: PartProps) {
  if (kind === 'ADDED' && category) {
    return (
      <span
        aria-hidden
        className={cn(MARK, 'mono text-[11px] font-bold', quiet && QUIET)}
        style={quiet ? undefined : { background: hexToRgba(category.color, 0.18), color: category.color }}
      >
        {initials(category.name)}
      </span>
    )
  }
  const [Icon, tone] = ICONS[kind]
  return <span aria-hidden className={cn(MARK, quiet ? QUIET : tone)}><Icon className="size-[18px]" /></span>
}

export function NoticeTitle({ notice: { kind, title, category } }: PartProps) {
  if (kind !== 'QUESTION' || !category) return title
  return (
    <>
      File “{title}” under{' '}
      <span className="whitespace-nowrap">
        <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full align-[1px]" style={{ background: category.color }} />
        {category.name}
      </span>
      ?
    </>
  )
}

const TONES: Record<TxType, string> = { INCOME: 'text-income', EXPENSE: 'text-expense', SAVINGS: 'text-savings', WITHDRAWAL: 'text-savings' }

/** A pot has no sign: the line beside it says whether the money went in or out. */
export function NoticeAmount({ notice: { amount }, quiet = false }: PartProps) {
  if (!amount) return null
  const sign = amount.type === 'INCOME' ? '+' : amount.type === 'EXPENSE' ? '−' : ''
  return (
    <span className={cn('tabular block shrink-0 text-right text-sm font-medium whitespace-nowrap', !quiet && TONES[amount.type])}>
      {sign}{fmtCur(amount.value, amount.currency)}
    </span>
  )
}
