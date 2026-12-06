import { revalidatePath } from 'next/cache'
import { CACHE_TAGS, revalidateFinanceTags } from '@/lib/cache'

/**
 * Invalidate everything a one-row ledger write can change. Installment
 * reconciliation and early settlement move a rule's next due date, paid count
 * and archived flag, so the recurring reads are invalidated with the
 * transaction ones (AGENTS.md rule 5). Works from Server Actions and route
 * handlers alike.
 */
export function revalidateTransactionWrites(): void {
  revalidateFinanceTags(CACHE_TAGS.transactions, CACHE_TAGS.recurring)
  revalidatePath('/transactions')
  revalidatePath('/dashboard')
  revalidatePath('/savings')
  revalidatePath('/renewals')
  revalidatePath('/recurring')
}
