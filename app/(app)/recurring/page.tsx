export const dynamic = 'force-dynamic'

import { getRecurringRules, getArchivedRecurringRules, getCategories, getRecurringBudgetSummary, getAnchorCurrency } from '@/lib/aggregations'
import type { AnchorRates } from '@/components/recurring/RecurringForm'
import { RecurringView, type SerialisedRule } from './RecurringView'
import { getRate, type Currency } from '@/lib/fx'
import { buildRecurringRuleViewModels } from '@/lib/recurring/view-model'

// What the sheet's amount converts to: rules are worth today's rate (rule 9).
async function ratesFor(anchor: string): Promise<AnchorRates> {
  return Object.fromEntries(await Promise.all(
    (['HUF', 'EUR', 'USD', 'GBP'] as const).map(async (c) => [c, await getRate(c, anchor as Currency)] as const),
  ))
}

export default async function RecurringPage() {
  const [rules, archived, categories, budget, anchorCurrency] = await Promise.all([
    getRecurringRules(),
    getArchivedRecurringRules(),
    getCategories(),
    getRecurringBudgetSummary(),
    getAnchorCurrency(),
  ])

  const [serialisedRules, archivedRules, rates]: [SerialisedRule[], SerialisedRule[], AnchorRates] = await Promise.all([
    buildRecurringRuleViewModels(rules, anchorCurrency),
    buildRecurringRuleViewModels(archived, anchorCurrency),
    ratesFor(anchorCurrency),
  ])

  return (
    <RecurringView
      rules={serialisedRules}
      archivedRules={archivedRules}
      categories={categories}
      budget={budget}
      anchorCurrency={anchorCurrency}
      rates={rates}
    />
  )
}
