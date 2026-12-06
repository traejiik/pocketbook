// Write-time checks shared by every path that creates or edits one transaction:
// the transaction sheet's Server Action and the `/api/v1` ingest route.

import { prisma } from '@/lib/prisma'
import { getAnchorCurrency } from '@/lib/fx'
import { fmtAnchor } from '@/lib/format'
import { getPotBalance } from '@/lib/savings/pot-balance'
import { kindForType, type TxType } from './type'

export type GuardFields = {
  type: TxType
  categoryId: string
  amount: number
  recurringRuleId?: string | null
}

// The category must be of the kind the type books against (a withdrawal comes out
// of a SAVINGS pot), and a withdrawal can neither link to a recurring rule nor take
// more than its pot holds. The pot check converts at the rate being locked now and
// excludes the row being edited; with no FX path it cannot judge, so it lets the
// write through rather than blocking on a missing rate.
export async function checkCategoryAndPot(
  fields: GuardFields,
  id: string | undefined,
  fxRate: number | null,
  logEarly: boolean,
): Promise<{ error: string } | null> {
  const category = await prisma.category.findUnique({ where: { id: fields.categoryId }, select: { kind: true, name: true } })
  if (!category) return { error: 'Category not found.' }
  if (category.kind !== kindForType(fields.type)) {
    return { error: `"${category.name}" is not a ${kindForType(fields.type).toLowerCase()} category.` }
  }
  if (fields.type !== 'WITHDRAWAL') return null
  if (fields.recurringRuleId || logEarly) return { error: 'A withdrawal cannot be linked to a recurring rule.' }
  if (fxRate === null) return null

  const [balance, anchor] = await Promise.all([getPotBalance(fields.categoryId, id), getAnchorCurrency()])
  const requested = fields.amount * fxRate
  if (requested > balance + 0.5) {
    return { error: `${category.name} only holds ${fmtAnchor(Math.max(0, balance), anchor)}.` }
  }
  return null
}
