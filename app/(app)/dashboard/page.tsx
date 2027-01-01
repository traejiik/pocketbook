export const dynamic = 'force-dynamic'

import { cookies } from 'next/headers'
import { DashboardMonths } from '@/components/dashboard/DashboardMonths'
import { NamesNote } from '@/components/dashboard/DashboardNotes'
import { InsightsLink } from '@/components/dashboard/InsightsLink'
import { RecentCard } from '@/components/dashboard/RecentCard'
import { SavedStrip } from '@/components/dashboard/SavedStrip'
import { UpcomingCard } from '@/components/dashboard/UpcomingCard'
import {
  getDashboardMonths,
  getLastAiInsight,
  getRecentTransactions,
  getSavingsSummary,
  getUpcomingRenewals,
} from '@/lib/aggregations'
import { ownerNamesDismissalCookie } from '@/lib/owner/names'
import { ownerOrder } from '@/lib/owner/order'
import { prisma } from '@/lib/prisma'

export default async function DashboardPage() {
  const namesNote = cookies().then((store) => store.has(ownerNamesDismissalCookie)
    ? null
    : prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true } }))

  const [months, upcoming, recent, savings, lastInsight, settings, owner] = await Promise.all([
    getDashboardMonths(7),
    getUpcomingRenewals(30),
    getRecentTransactions(5),
    getSavingsSummary(),
    getLastAiInsight(),
    prisma.appSettings.findUnique({ where: { id: 'singleton' } }),
    namesNote,
  ])
  const anchor = settings?.anchorCurrency ?? 'HUF'
  const hasSavings = savings.pots.some((p) => p.includeInSavings)

  return (
    <DashboardMonths
      months={months}
      anchor={anchor}
      notes={owner && (!settings?.instanceName || !owner.displayName) ? <NamesNote /> : null}
    >
      <UpcomingCard upcoming={upcoming} anchor={anchor} className="col-span-12 md:col-span-6 min-[1241px]:col-span-4" />
      <RecentCard transactions={recent} className="col-span-12 md:col-span-6 min-[1241px]:col-span-4" />
      {hasSavings && <SavedStrip savings={savings} anchor={anchor} className="col-span-12 min-[1241px]:col-span-8" />}
      <InsightsLink
        last={lastInsight?.generatedAt ?? null}
        className={hasSavings ? 'col-span-12 min-[1241px]:col-span-4' : 'col-span-12'}
      />
    </DashboardMonths>
  )
}
