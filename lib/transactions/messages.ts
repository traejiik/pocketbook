import { notify } from '@/lib/ui-notify'
import type { TxInput } from '@/server-actions/transactions'

const ADDED = { EXPENSE: 'Added to', INCOME: 'Added to', SAVINGS: 'Moved into', WITHDRAWAL: 'Taken out of' } as const

/** What the bell says about a saved transaction. Its note is the owner's own, and never in it. */
export function saySaved(input: TxInput, category: { name: string; color: string }, remark?: string) {
  const { id, description, amount, currency, type } = input
  if (id) return notify.success(`${description} saved`, { detail: remark })
  notify.added({
    title: description,
    detail: `${ADDED[type]} ${category.name}`,
    amount: { value: Math.abs(amount), currency, type },
    category: { id: null, name: category.name, color: category.color },
  })
}

export function sayNotSaved({ id, description }: Pick<TxInput, 'id' | 'description'>, reason: string) {
  notify.error('Not saved', { detail: `${id ? `Your edit to ${description} was undone` : `${description} was not added`}. ${reason}` })
}
