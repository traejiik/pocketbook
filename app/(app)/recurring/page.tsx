export const dynamic = 'force-dynamic'

import { getRecurringRules, getArchivedRecurringRules, getCategories, getAnchorCurrency } from '@/lib/aggregations'
import type { AnchorRates } from '@/components/recurring/RecurringForm'
import { RecurringView } from './RecurringView'
import { civilTodayUtc } from '@/lib/format'
import { getRate, type Currency } from '@/lib/fx'
import { formatDateOnly } from '@/lib/recurring/dates'
import { loadSubscriptions } from '@/lib/recurring/load-subscriptions'
import { buildRecurringRuleViewModels } from '@/lib/recurring/view-model'

// What the sheet's amount converts to: rules are worth today's rate (rule 9).
async function ratesFor(anchor: string): Promise<AnchorRates> {
  return Object.fromEntries(await Promise.all(
    (['HUF', 'EUR', 'USD', 'GBP'] as const).map(async (c) => [c, await getRate(c, anchor as Currency)] as const),
  ))
}

export default async function RecurringPage() {
  const [rules, archived, categories, anchorCurrency, subscriptions] = await Promise.all([
    getRecurringRules(),
    getArchivedRecurringRules(),
    getCategories(),
    getAnchorCurrency(),
    loadSubscriptions(),
  ])

  const [serialisedRules, archivedRules, rates] = await Promise.all([
    buildRecurringRuleViewModels(rules, anchorCurrency),
    buildRecurringRuleViewModels(archived, anchorCurrency),
    ratesFor(anchorCurrency),
  ])

  return (
    <RecurringView
      rules={serialisedRules}
      archivedRules={archivedRules}
      categories={categories}
      anchorCurrency={anchorCurrency}
      rates={rates}
      today={formatDateOnly(civilTodayUtc())}
      subscriptionsId={subscriptions.chosen?.id ?? null}
    />
  )
}
