// The line under the amount in the transaction sheet for a deposit or a
// withdrawal: what the chosen pot holds, or will hold. Amounts are in the anchor.

export interface PotLine {
  prefix: string
  amount: number
  text: string
  /** The withdrawal asks for more than the pot holds. */
  over: boolean
}

export function potLine(input: {
  type: 'SAVINGS' | 'WITHDRAWAL'
  pot: string
  /** The pot's balance without the transaction being edited. */
  available: number
  /** The typed amount, or null when it cannot be put in the anchor. */
  requested: number | null
}): PotLine {
  const { type, pot, available, requested } = input
  if (!requested) return { prefix: '', amount: available, text: `in ${pot}`, over: false }
  if (type === 'SAVINGS') return { prefix: '', amount: available + requested, text: `in ${pot} after this`, over: false }
  // Half a unit of slack, so a rounded balance can still be emptied.
  if (requested > available + 0.5) return { prefix: 'Only ', amount: Math.max(0, available), text: `in ${pot}`, over: true }
  return { prefix: '', amount: available - requested, text: `left in ${pot}`, over: false }
}
