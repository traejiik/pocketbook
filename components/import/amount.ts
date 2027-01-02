import { fmtCur, fmtDate } from '@/lib/format'
import type { ReviewItem } from '@/lib/import/review'

const TONE: Record<string, string> = { INCOME: 'text-income', EXPENSE: 'text-expense', SAVINGS: 'text-savings', WITHDRAWAL: 'text-savings' }

export const toneOf = (type: string | null) => (type && TONE[type]) || ''

export const amountText = (amount: number, currency: string) => fmtCur(amount, currency as Parameters<typeof fmtCur>[1])

/** "28 Dec", with the year when it is not this one: imports are often old history. */
export function dayText(item: Pick<ReviewItem, 'date'>, today: Date = new Date()): string {
  return fmtDate(item.date, { short: item.date.startsWith(String(today.getFullYear())) })
}
