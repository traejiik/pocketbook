export const dynamic = 'force-dynamic'

import Link from 'next/link'
import { cookies } from 'next/headers'
import { ChevronRight, Sparkles, ArrowRight, TriangleAlert } from 'lucide-react'
import {
  getCurrentMonthKpis,
  getLastMonthKpis,
  getExpensesByCategory,
  getLastMonthExpensesByCategory,
  getUpcomingRenewals,
  getRecentTransactions,
  getMonthlyTrend,
  getLastAiInsight,
  getAiInsightCount,
  getCurrentMonthOpeningBalance,
  getCurrentMonthBalanceNet,
  getBalanceTrend,
  getSavingsSummary,
} from '@/lib/aggregations'
import { prisma } from '@/lib/prisma'
import { pingOllama } from '@/lib/insights/ollama'
import { fmtAnchor, fmtCur, fmtDate } from '@/lib/format'
import { originalOf } from '@/lib/foreign-currencies'
import { summariseRenewalHorizon } from '@/lib/recurring/renewals'
import { KpiBig } from '@/components/finance/KpiBig'
import { BalanceHero } from '@/components/dashboard/BalanceHero'
import { GaugeMeter } from '@/components/finance/GaugeMeter'
import { CalmCard, CalmCardHead } from '@/components/finance/CalmCard'
import { CategoryAvatar } from '@/components/finance/CategoryAvatar'
import { ReviewDot } from '@/components/transactions/ReviewBar'
import { paidAmountText } from '@/components/transactions/rows'
import { SavingsCard } from '@/components/dashboard/SavingsCard'
import { isSavingsType, typeGlyph } from '@/lib/transactions/type'
import { DashboardChartSection } from './DashboardChartSection'
import { Button, buttonVariants } from '@/components/ui/button'
import { ownerNamesDismissalCookie } from '@/lib/owner/names'
import { dismissOwnerNamesPrompt } from '@/server-actions/owner-names'
import { ownerOrder } from '@/lib/owner/order'

export default async function DashboardPage() {
  // Fetch settings first so pingOllama can start as soon as the URL is known,
  // overlapping with the remaining DB queries rather than running serially after them.
  const settingsPromise = prisma.appSettings.findUnique({ where: { id: 'singleton' } })
  const pingPromise = settingsPromise.then(s => pingOllama(s?.ollamaUrl ?? 'http://ollama:11434'))
  const ownerNames = cookies().then(store => store.has(ownerNamesDismissalCookie)
    ? null
    : prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true } }))

  const [kpis, lastKpis, opening, balanceNet, balanceTrend, byCategory, lastMonthByCategory, upcoming, recentTx, trend6mo, lastInsight, insightCount, savings, settings, ollamaReachable, owner] = await Promise.all([
    getCurrentMonthKpis(),
    getLastMonthKpis(),
    getCurrentMonthOpeningBalance(),
    getCurrentMonthBalanceNet(),
    getBalanceTrend(6),
    getExpensesByCategory(),
    getLastMonthExpensesByCategory(),
    getUpcomingRenewals(30),
    getRecentTransactions(4),
    getMonthlyTrend(6),
    getLastAiInsight(),
    getAiInsightCount(),
    getSavingsSummary(),
    settingsPromise,
    pingPromise,
    ownerNames,
  ])

  const anchor = settings?.anchorCurrency ?? 'HUF'

  function kpiDelta(curr: number, prev: number) {
    if (prev === 0) return null;
    const pct = ((curr - prev) / prev) * 100;
    return { label: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, up: pct >= 0 };
  }

  const incomeDelta = kpiDelta(kpis.income, lastKpis.income)
  const expenseDelta = kpiDelta(kpis.expense, lastKpis.expense)
  const netDelta = kpiDelta(kpis.net, lastKpis.net)
  const savingsDelta = kpiDelta(kpis.savings, lastKpis.savings)

  function deltaFootnote(d: { up: boolean } | null) {
    if (!d) return 'No prior data';
    return d.up ? 'Increased from last month' : 'Decreased from last month';
  }

  // Jars (savings categories left out of total savings) come off Net without showing
  // under Savings, so the Net tile says so. Otherwise the four tiles would not add up.
  const jarNote = Math.round(kpis.setAside) === 0
    ? null
    : `${fmtAnchor(Math.abs(kpis.setAside), anchor)} ${kpis.setAside > 0 ? 'into' : 'out of'} jars`

  // Month-to-month carry-over: the running balance is this month's opening plus its
  // balance net — the month's net over categories that count toward the balance
  // (equal to `kpis.net` unless a category is excluded). Net itself stays the
  // month's own figure. Null (hero hidden) when the starting balance has no FX path.
  const balance = opening.opening === null ? null : opening.opening + balanceNet
  // Unconvertible rows in either read are excluded from the figures, so one notice
  // covers both counts.
  const excludedCount = kpis.unconvertibleCount + opening.unconvertibleCount

  const now = new Date()
  const monthLabel = now.toLocaleDateString('en-GB', { month: 'short' })
  const monthLong = now.toLocaleDateString('en-GB', { month: 'long' })
  // Same total as the Renewals page's 30-day headline: every charge inside the
  // window (repeats and remaining installments included), with rules that have no
  // FX path counted separately instead of as zero.
  const upcomingSummary = summariseRenewalHorizon(
    upcoming.map((r) => ({ ...r, rule: { ...r.rule, nextDue: r.rule.nextDue.toISOString().slice(0, 10) } })),
    30,
  )
  const upcomingConverted = upcomingSummary.items.length === 0
    || upcomingSummary.items.some((r) => r.hufEquivalent !== null)
  const upcomingSub = `Next 30 days · ${upcomingConverted ? fmtAnchor(upcomingSummary.total, anchor) : 'FX unavailable'}${
    upcomingConverted && upcomingSummary.unconvertibleOccurrences > 0
      ? ` · ${upcomingSummary.unconvertibleOccurrences} without FX`
      : ''
  }`
  const lastInsightDate = lastInsight
    ? lastInsight.generatedAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    : null

  return (
    <div className="motion-rise px-4 lg:px-7 pb-9 pt-1 space-y-4 max-w-[1320px] mx-auto">
      {owner && (!settings?.instanceName || !owner.displayName) && (
        <aside className="calm-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p className="text-sm">Add your display name and instance name in Settings.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/settings/general#owner-names" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Edit names</Link>
            <form action={dismissOwnerNamesPrompt}>
              <Button type="submit" variant="ghost" size="sm">Dismiss</Button>
            </form>
          </div>
        </aside>
      )}
      {/* Unconvertible-currency notice — totals exclude rows with no FX path */}
      {excludedCount > 0 && (
        <div className="calm-card px-4 py-3 text-[12.5px] flex items-start gap-2.5">
          <TriangleAlert className="w-4 h-4 shrink-0 text-expense mt-0.5" />
          <span className="text-muted-foreground">
            <span className="text-foreground font-medium">
              {excludedCount} transaction{excludedCount === 1 ? '' : 's'}
              {opening.unconvertibleCount > 0 ? ' in the ledger' : ' this month'}
              {' '}couldn&apos;t be converted to {anchor}.
            </span>{' '}
            The totals below exclude {excludedCount === 1 ? 'it' : 'them'} — add a rate in{' '}
            <Link href="/settings/general" className="text-foreground underline underline-offset-2">Settings</Link>.
          </span>
        </div>
      )}

      {/* Balance hero — month-to-month carry-over (an addition to the v5 dashboard) */}
      {balance !== null && (
        <BalanceHero balance={balance} monthNet={balanceNet} trend={balanceTrend} currency={anchor} />
      )}

      {/* KPI row — 2-up on mobile, four-up from tablet (matches v5 tablet prototype) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiBig label="Income" value={kpis.income} tone="income" deltaPct={incomeDelta?.label ?? '—'} footnote={deltaFootnote(incomeDelta)} currency={anchor} />
        <KpiBig label="Expenses" value={kpis.expense} tone="expense" deltaPct={expenseDelta?.label ?? '—'} footnote={deltaFootnote(expenseDelta)} currency={anchor} />
        <KpiBig label="Net" value={kpis.net} tone="income" deltaPct={netDelta?.label ?? '—'} footnote={jarNote ?? deltaFootnote(netDelta)} footnoteFirst={jarNote !== null} currency={anchor} />
        <KpiBig label="Savings" value={kpis.savings} tone="savings" deltaPct={savingsDelta?.label ?? '—'} footnote={deltaFootnote(savingsDelta)} currency={anchor} />
      </div>

      {/* 12-col grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* Expenses by category (client island) */}
        <DashboardChartSection
          byCategory={byCategory}
          lastMonthByCategory={lastMonthByCategory}
          trend6mo={trend6mo}
          totalExpense={kpis.expense}
          anchorCurrency={anchor}
        />

        {/* Grid order is the desktop order: this month's spending (Expenses 7 | Income used 5),
            then what's next (Renewals 5 | Recent 4 | AI 3), then Savings. Mobile pulls Renewals
            to the top (order-*); tablet keeps the v5 pairs (md:order-*). */}

        {/* Income used — gauge */}
        <CalmCard className="col-span-12 md:col-span-6 lg:col-span-5 order-3 md:order-2 lg:order-none p-6 flex flex-col">
          <CalmCardHead
            title="Income used"
            sub={`${fmtAnchor(kpis.expense + kpis.savings + kpis.setAside, anchor)} of ${fmtAnchor(kpis.income, anchor)}`}
            right={
              <span className="mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground bg-secondary/80 rounded-full px-2.5 py-1">
                {monthLabel}
              </span>
            }
          />
          <div className="flex-1 flex items-center justify-center">
            <GaugeMeter percent={kpis.incomeUsedPct} />
          </div>
          <div className="flex items-center justify-center gap-5">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-income" />
              Used
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className="w-3 h-2.5 rounded-sm"
                style={{
                  background: 'repeating-linear-gradient(45deg, hsl(var(--muted-foreground) / 0.35) 0 2px, transparent 2px 5px)',
                  border: '1px solid hsl(var(--border))',
                }}
              />
              Remaining
            </span>
          </div>
        </CalmCard>

        {/* Upcoming renewals — first card on mobile; its first row is the next renewal */}
        <CalmCard className="col-span-12 md:col-span-6 lg:col-span-5 order-1 md:order-3 lg:order-none p-6">
          <CalmCardHead
            title="Upcoming renewals"
            sub={upcomingSub}
            right={
              <Link href="/renewals" className="text-[12px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors">
                <span className="md:hidden">All</span>
                <span className="hidden md:inline">View all</span>
                <ChevronRight className="w-3 h-3" />
              </Link>
            }
          />
          <div className="mt-3">
            {upcoming.slice(0, 6).map(({ rule, daysAway, hufEquivalent }, i) => (
              <div
                key={rule.id}
                className={`items-center gap-3 py-[9.5px] ${i >= 4 ? 'hidden md:flex' : 'flex'} ${i ? 'border-t border-border/40' : ''}`}
              >
                <div className="w-9 h-9 rounded-[10px] bg-secondary/70 flex flex-col items-center justify-center shrink-0">
                  <div className="text-[8.5px] text-muted-foreground uppercase mono leading-none">
                    {rule.nextDue.toLocaleDateString('en-GB', { month: 'short' })}
                  </div>
                  <div className="text-[12.5px] font-semibold leading-none mt-0.5 tabular">
                    {rule.nextDue.getDate()}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium truncate">{rule.name}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: rule.category.color }} />
                    <span>{rule.category.name}</span>
                    <span className="opacity-50">·</span>
                    <span>in {daysAway} day{daysAway === 1 ? '' : 's'}</span>
                    {rule.installmentTotal && (
                      <span className="renewal-badge mono text-[10px] tabular rounded-full px-1.5 py-px leading-none">
                        {rule.installmentPaid ?? 0}/{rule.installmentTotal}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right tabular text-[13px] shrink-0">
                  {fmtCur(Number(rule.amount), rule.currency as 'HUF' | 'USD' | 'EUR' | 'GBP')}
                  {rule.currency !== anchor && hufEquivalent !== null && (
                    <div className="text-[10.5px] text-muted-foreground">≈ {fmtAnchor(hufEquivalent, anchor)}</div>
                  )}
                </div>
              </div>
            ))}
            {upcoming.length === 0 && (
              <div className="py-6 text-center text-[12px] text-muted-foreground">
                No renewals in the next 30 days
              </div>
            )}
          </div>
        </CalmCard>

        {/* Recent activity */}
        <CalmCard className="col-span-12 md:col-span-6 lg:col-span-4 order-4 lg:order-none p-6">
          <CalmCardHead
            title="Recent activity"
            sub={`Last ${recentTx.length} transactions`}
            right={
              <>
                <span className="md:hidden text-[11px] text-muted-foreground">{monthLong}</span>
                <Link href="/transactions" className="hidden md:inline-flex text-[12px] text-muted-foreground hover:text-foreground items-center gap-1 transition-colors">
                  View all <ChevronRight className="w-3 h-3" />
                </Link>
              </>
            }
          />
          <div className="mt-3">
            {recentTx.length === 0 && (
              <div className="py-6 text-center text-[12px] text-muted-foreground">
                No transactions this month
              </div>
            )}
            {recentTx.map((t: (typeof recentTx)[number], i: number) => {
              return (
                <div
                  key={t.id}
                  className={`flex items-center gap-3 py-[9.5px] ${i ? 'border-t border-border/40' : ''}`}
                >
                  <CategoryAvatar name={t.category.name} color={t.category.color} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {t.needsReview && <ReviewDot />}
                      <span className="text-[13px] font-medium truncate">{t.description}</span>
                      {t.needsReview && <span className="sr-only">, needs review</span>}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      <span>{t.category.name}</span>
                      <span className="mx-1.5 opacity-50">·</span>
                      <span className="mono">{fmtDate(t.date.toISOString().split('T')[0], { short: true })}</span>
                    </div>
                  </div>
                  <div
                    className="tabular text-[13px] font-medium shrink-0"
                    style={{
                      color:
                        t.type === 'INCOME'
                          ? 'hsl(var(--income))'
                          : isSavingsType(t.type)
                          ? 'hsl(var(--savings))'
                          : 'hsl(var(--foreground) / 0.85)',
                    }}
                  >
                    {typeGlyph(t.type)}
                    {paidAmountText({ amount: Number(t.amount), currency: t.currency, original: originalOf(t) })}
                  </div>
                </div>
              )
            })}
          </div>
        </CalmCard>

        {/* AI Insights — model beside the title; body adapts the real insight state (no fake
            commentary). One slim row on tablet, a column card in the desktop 3-col slot. */}
        <CalmCard className="col-span-12 lg:col-span-3 order-6 md:order-5 lg:order-none p-5 md:px-6 md:py-4 lg:p-6 flex flex-col md:flex-row md:items-center md:gap-6 lg:flex-col lg:items-stretch lg:gap-0">
          <div className="flex items-center gap-2 md:shrink-0">
            <span className="text-primary"><Sparkles className="w-[18px] h-[18px]" /></span>
            <span className="text-[14.5px] font-semibold tracking-tight whitespace-nowrap">AI Insights</span>
            <span className="mono text-[10.5px] text-muted-foreground ml-auto md:ml-2 lg:ml-auto min-w-0 truncate">{settings?.ollamaModel ?? 'No model picked'}</span>
          </div>
          <div className="text-[12.5px] text-muted-foreground mt-2.5 md:mt-0 lg:mt-3 leading-relaxed flex-1 min-w-0 line-clamp-2 lg:line-clamp-none">
            {!ollamaReachable
              ? 'The Ollama endpoint is unreachable. Configure it in Settings to start generating insights.'
              : insightCount > 0
              ? `${insightCount} insight${insightCount === 1 ? '' : 's'} generated so far${lastInsightDate ? ` · last on ${lastInsightDate}` : ''}. Generate fresh commentary on where the money went.`
              : 'No insights generated yet. Generate fresh commentary on where the money went.'}
          </div>
          {ollamaReachable ? (
            <Link
              href="/insights"
              className="mt-4 md:mt-0 lg:mt-4 w-full md:w-auto md:px-5 lg:w-full lg:px-0 md:shrink-0 inline-flex items-center justify-center gap-2 h-11 md:h-10 lg:h-9 rounded-[12px] lg:rounded-[10px] bg-secondary/90 hover:bg-secondary text-foreground font-medium text-[13px] lg:text-[12px] motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Generate <ArrowRight className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </Link>
          ) : (
            <Link
              href="/settings/ai-insights"
              className="mt-4 md:mt-0 lg:mt-4 w-full md:w-auto md:px-5 lg:w-full lg:px-0 md:shrink-0 inline-flex items-center justify-center gap-2 h-11 md:h-10 lg:h-9 rounded-[12px] lg:rounded-[10px] border border-border font-medium text-[13px] lg:text-[12px] hover:bg-accent motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Configure Ollama
            </Link>
          )}
        </CalmCard>

        {/* All-time savings: last on every tier; details on /savings */}
        {savings.pots.some((p) => p.includeInSavings) && (
          <SavingsCard summary={savings} anchor={anchor} className="col-span-12 order-5 md:order-6 lg:order-none" />
        )}
      </div>
    </div>
  )
}
