import { Repeat } from 'lucide-react'
import { ConvertedDot } from '@/components/transactions/ConvertedDot'
import { NoteMark } from '@/components/transactions/NoteMark'
import { ReviewDot, WalletMark } from '@/components/transactions/ReviewBar'
import { convertedText, paidAmountText } from '@/components/transactions/rows'
import type { SerializedTx } from '@/components/transactions/TransactionsView'
import { isSavingsType, typeGlyph } from '@/lib/transactions/type'
import { cn } from '@/lib/utils'

// The parts a ledger row is made of, shared by the table and the phone list.

export interface TxGroup {
  date: string
  items: SerializedTx[]
}

export interface LedgerProps {
  groups: TxGroup[]
  /** A row's signed value in the main currency; null without a rate. */
  value: (tx: SerializedTx) => number | null
  anchor: string
  onRow: (tx: SerializedTx) => void
}

/** "Tuesday 29 December". Put together by hand, as browsers and Node disagree on a comma. */
export function dayLabel(date: string): string {
  const day = new Date(`${date}T00:00`)
  const part = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString('en-GB', options)
  return `${part({ weekday: 'long' })} ${day.getDate()} ${part({ month: 'long' })}`
}

export const isSaving = (tx: SerializedTx) => tx.id.startsWith('optimistic-')

/** The name and its marks, always in this order: review, name, note, recurring, Apple Pay. */
export function RowName({ tx }: { tx: SerializedTx }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {tx.needsReview && <ReviewDot />}
      <span className="truncate text-[13.5px] font-medium leading-5">{tx.description}</span>
      {tx.note && <NoteMark note={tx.note} />}
      {tx.recurringRuleId && (
        <span title="Recurring" className="shrink-0 text-muted-foreground/70"><Repeat className="size-3" aria-hidden="true" /></span>
      )}
      {tx.source === 'WALLET' && <WalletMark />}
    </span>
  )
}

export function RowCategory({ tx, className }: { tx: SerializedTx; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5 text-muted-foreground', className)}>
      <i className="size-1.5 shrink-0 rounded-full" style={{ background: tx.category.color }} aria-hidden="true" />
      <span className="truncate">{tx.category.name}</span>
    </span>
  )
}

/** What was paid, with its value in the main currency below when that is not the same. */
export function RowAmount({ tx, value, anchor, convertedClassName }: {
  tx: SerializedTx
  value: number | null
  anchor: string
  convertedClassName?: string
}) {
  const tone = tx.type === 'INCOME' ? 'text-income' : isSavingsType(tx.type) ? 'text-savings' : 'text-expense'
  return (
    <span className="tabular whitespace-nowrap text-right">
      <span className={cn('block text-[13.5px] font-medium leading-5', tone)}>{typeGlyph(tx.type)}{paidAmountText(tx)}</span>
      {(tx.original != null || tx.currency !== anchor) && (
        <span className={cn('flex items-center justify-end gap-1.5 text-[11.5px] leading-[17px] text-muted-foreground', convertedClassName)}>
          {tx.original && <ConvertedDot />}
          {convertedText(value, anchor)}
        </span>
      )}
    </span>
  )
}
