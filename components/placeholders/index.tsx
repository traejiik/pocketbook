import type { ReactNode } from 'react'
import { CategoriesPlaceholder } from '@/components/placeholders/Categories'
import { DashboardPlaceholder } from '@/components/placeholders/Dashboard'
import { InsightsPlaceholder } from '@/components/placeholders/Insights'
import { RecurringPlaceholder } from '@/components/placeholders/Recurring'
import { SavingsPlaceholder } from '@/components/placeholders/Savings'
import { SettingsPlaceholder } from '@/components/placeholders/Settings'
import { TransactionsPlaceholder } from '@/components/placeholders/Transactions'
import type { PlaceholderId } from '@/lib/page-move'

/**
 * A page's own shape while it opens: real names and headings, and grey where the data goes.
 * It can be neither read nor used; `PageOrPlaceholder` says which page is opening.
 */
export function PagePlaceholder({ id, path, today, anchor, model }: {
  id: PlaceholderId
  /** Where it leads, for the section of Settings. */
  path: string
  /** `YYYY-MM-DD` */
  today: string
  anchor: string
  model: string
}) {
  const pages: Record<PlaceholderId, () => ReactNode> = {
    dashboard: () => <DashboardPlaceholder today={today} />,
    transactions: () => <TransactionsPlaceholder today={today} anchor={anchor} />,
    recurring: () => <RecurringPlaceholder today={today} anchor={anchor} />,
    savings: () => <SavingsPlaceholder today={today} />,
    categories: () => <CategoriesPlaceholder />,
    insights: () => <InsightsPlaceholder model={model} />,
    settings: () => <SettingsPlaceholder path={path} />,
    profile: () => <SettingsPlaceholder path={path} />,
  }
  return <div data-placeholder={id} inert aria-hidden="true">{pages[id]()}</div>
}
