import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { SessionProvider } from 'next-auth/react';
import { AppShell } from '@/components/shell/AppShell';
import { TransactionSheetProvider } from '@/components/providers/sheet-context';
import { PageMoveProvider } from '@/components/providers/page-move-context';
import { NotificationsProvider } from '@/components/providers/notifications-context';
import { getAnchorCurrency, getAnchorRates } from '@/lib/fx';
import { getBell } from '@/lib/bell/read';
import { getPotBalances, getRecentTransactions, getUpcomingRenewals } from '@/lib/aggregations';
import { DRAW_ONCE_SCRIPT } from '@/lib/draw-once';
import { civilTodayUtc } from '@/lib/format';
import { SOON_DAYS } from '@/lib/recurring/countdown';
import { originalOf } from '@/lib/foreign-currencies';
import { prisma } from '@/lib/prisma';
import { loadResolverContext } from '@/lib/categorise/context';
import { compactResolverContext } from '@/lib/categorise/resolve';
import type { NavShortcuts } from '@/components/shell/MobileNav';
import type { SerializedCategory, SerializedRecurringRule } from '@/components/transactions/TransactionForm';

/** Rows in each of the phone tab bar's hold lists. */
const SHORTCUTS = 4;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  const [renewalsSoon, categories, recurringRules, rates, pots, resolverContext, recent, anchorCurrency, settings, bell] = await Promise.all([
    getUpcomingRenewals(SOON_DAYS),
    prisma.category.findMany({ orderBy: { name: 'asc' } }),
    prisma.recurringRule.findMany({ where: { archived: false }, orderBy: { name: 'asc' } }),
    getAnchorRates(),
    getPotBalances(),
    loadResolverContext(),
    getRecentTransactions(SHORTCUTS),
    getAnchorCurrency(),
    prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { ollamaModel: true } }),
    getBell(),
  ]);
  // The sheet resolves categories in the browser as you type (rule 4: no client fetch).
  const resolver = compactResolverContext(resolverContext);
  const potBalances = Object.fromEntries(pots.map((p) => [p.id, p.balance]));

  const serialisedCategories: SerializedCategory[] = categories.map(c => ({
    id: c.id, name: c.name, color: c.color, kind: c.kind, includeInBalance: c.includeInBalance,
  }));

  const serialisedRules: SerializedRecurringRule[] = recurringRules.map(r => ({
    id: r.id, name: r.name, cycle: r.cycle, cycleInterval: r.cycleInterval, kind: r.kind,
    nextDue: r.nextDue.toISOString().slice(0, 10),
    anchorDay: r.anchorDay,
    amount: Number(r.amount),
    currency: r.currency as SerializedRecurringRule['currency'],
    categoryId: r.categoryId,
  }));

  const categoryOf = new Map(categories.map((c) => [c.id, { name: c.name, color: c.color }]));
  const ruleNames = new Map(recurringRules.map((r) => [r.id, r.name]));
  const shortcuts: NavShortcuts = {
    recent: recent.map((t) => ({
      id: t.id,
      date: t.date.toISOString().slice(0, 10),
      description: t.description,
      note: t.note,
      amount: Math.abs(Number(t.amount)),
      currency: t.currency,
      original: originalOf(t),
      type: t.type,
      categoryId: t.categoryId,
      recurringRuleId: t.recurringRuleId,
      coversDueDate: t.coversDueDate?.toISOString().slice(0, 10) ?? null,
      recurringRuleName: (t.recurringRuleId && ruleNames.get(t.recurringRuleId)) || null,
      category: { name: t.category.name, color: t.category.color },
    })),
    rules: serialisedRules
      .toSorted((a, b) => a.nextDue.localeCompare(b.nextDue))
      .slice(0, SHORTCUTS)
      .flatMap((r) => {
        const category = categoryOf.get(r.categoryId);
        return category ? [{ id: r.id, name: r.name, nextDue: r.nextDue, category }] : [];
      }),
    pots: pots.slice(0, SHORTCUTS).map((p) => ({ id: p.id, name: p.name, color: p.color, balance: p.balance })),
    anchorCurrency,
  };

  return (
    <SessionProvider session={session}>
      {/* Before the page paints, so a repeat visit never starts a draw. */}
      <script dangerouslySetInnerHTML={{ __html: DRAW_ONCE_SCRIPT }} />
      <NotificationsProvider bell={bell} dueCount={renewalsSoon.length}>
        <TransactionSheetProvider potBalances={potBalances} resolver={resolver}>
          <PageMoveProvider>
            <AppShell
              today={civilTodayUtc().toISOString().slice(0, 10)}
              categories={serialisedCategories}
              recurringRules={serialisedRules}
              rates={rates}
              displayName={session.user.name ?? 'User'}
              model={settings?.ollamaModel ?? 'llama3.1:8b'}
              shortcuts={shortcuts}
            >
              {children}
            </AppShell>
          </PageMoveProvider>
        </TransactionSheetProvider>
      </NotificationsProvider>
    </SessionProvider>
  );
}
