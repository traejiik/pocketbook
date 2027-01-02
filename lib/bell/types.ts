import type { Currency } from '@/lib/fx'
import type { TxType } from '@/lib/transactions/type'

export const NOTICE_KINDS = ['ADDED', 'DONE', 'QUESTION', 'ERROR'] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]

/** One message in the bell. A toast is the newest of them, shown for a few seconds. */
export interface Notice {
  id: string
  kind: NoticeKind
  /** For a question, the merchant it asks about. */
  title: string
  detail: string | null
  /** The page it came from ("Recurring"), shown in the bell when there is no detail. */
  place: string | null
  /** What was added. `value` is never negative: the type says which way it went. */
  amount: { value: number; currency: Currency; type: TxType } | null
  /** `id` only on a question, for the category it offers. */
  category: { id: string | null; name: string; color: string } | null
  read: boolean
  /** ISO time. */
  at: string
}

export type NewNotice = Omit<Notice, 'read' | 'at'>

/** What the page loads: every new one up to a limit, and the newest read ones. */
export interface BellData {
  fresh: Notice[]
  read: Notice[]
  /** How many read ones there are, loaded or not. */
  readCount: number
}

export const KEEP_DAYS = 90
export const FRESH_LIMIT = 100
export const READ_LIMIT = 30
export const OLDER_LIMIT = 50
export const TITLE_MAX = 120
export const DETAIL_MAX = 300
