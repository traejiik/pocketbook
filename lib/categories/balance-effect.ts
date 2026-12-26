import type { CategoryKindName } from '../transactions/type'

type SwitchEffect = { amount: number; text: string }

/**
 * What switching "Include in balance" does to the running balance, for a category
 * that already has transactions. `total` is the category's all-time figure
 * (`categoriesWithStats`): positive for income earned, money spent, or a pot's
 * balance, and negative for a pot that has paid out more than it took in.
 * Null when the balance would not move.
 */
export function balanceEffect({ kind, total, saved, next }: {
  kind: CategoryKindName
  total: number
  saved: boolean
  next: boolean
}): SwitchEffect | null {
  if (saved === next || total === 0) return null
  const included = kind === 'INCOME' ? total : -total
  const change = next ? included : -included
  return {
    amount: Math.abs(change),
    text: change > 0 ? 'goes back into your balance, in every month' : 'comes out of your balance, in every month',
  }
}

/**
 * The same for "Include in savings": what total savings gains or loses when a pot
 * with this balance is counted or left out.
 */
export function savingsEffect({ total, saved, next }: {
  total: number
  saved: boolean
  next: boolean
}): SwitchEffect | null {
  if (saved === next || total === 0) return null
  const change = next ? total : -total
  return {
    amount: Math.abs(change),
    text: change > 0 ? 'goes back into total savings, in every month' : 'comes out of total savings, in every month',
  }
}
