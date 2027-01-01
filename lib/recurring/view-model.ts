import { toAnchor, isCurrency } from '@/lib/fx'
import type { Cadence } from '@/lib/recurring/dates'

type RuleCategory = {
  id: string
  name: string
  color: string
  kind: string
}

export type RecurringRuleForView = Cadence & {
  id: string
  name: string
  amount: number | { toString(): string }
  currency: string
  nextDue: Date
  kind: string
  categoryId: string
  installmentPaid: number | null
  installmentTotal: number | null
  installmentEndsOn: Date | null
  archived: boolean
  category: RuleCategory
  _count?: { transactions: number }
}

function toDateStr(d: Date) {
  return d.toISOString().split('T')[0]
}

export async function buildRecurringRuleViewModels(
  rules: RecurringRuleForView[],
  anchorCurrency: string,
) {
  return Promise.all(
    rules.map(async (rule) => {
      const amount = Number(rule.amount)
      const anchorEquivalent = rule.currency === anchorCurrency || !isCurrency(rule.currency)
        ? null
        : await toAnchor(Math.abs(amount), rule.currency)

      return {
        id: rule.id,
        name: rule.name,
        amount,
        currency: rule.currency,
        cycle: rule.cycle,
        cycleInterval: rule.cycleInterval,
        nextDue: toDateStr(rule.nextDue),
        anchorDay: rule.anchorDay,
        kind: rule.kind,
        categoryId: rule.categoryId,
        installmentPaid: rule.installmentPaid,
        installmentTotal: rule.installmentTotal,
        installmentEndsOn: rule.installmentEndsOn ? toDateStr(rule.installmentEndsOn) : null,
        archived: rule.archived,
        category: rule.category,
        anchorEquivalent,
        hasTransactions: (rule._count?.transactions ?? 0) > 0,
      }
    }),
  )
}

export type SerialisedRule = Awaited<ReturnType<typeof buildRecurringRuleViewModels>>[number]
