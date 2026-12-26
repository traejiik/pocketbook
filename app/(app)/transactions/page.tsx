export const dynamic = 'force-dynamic'

import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { monthKeyOf } from '@/lib/format';
import { originalOf } from '@/lib/foreign-currencies';
import { getAnchorCurrency, getOpeningBalance } from '@/lib/aggregations';
import { TransactionsView, type SerializedTx } from '@/components/transactions/TransactionsView';
import type { SerializedCategory, SerializedRecurringRule } from '@/components/transactions/TransactionForm';

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;

  // The month is a calendar key; its bounds are UTC midnights, the same encoding as
  // the `@db.Date` column. Local-midnight bounds (date-fns `startOfMonth`) sat an
  // hour or two before UTC midnight under `TZ=Europe/Budapest`, so the previous
  // month's last day leaked into the list. The default month follows the server's
  // local calendar, like `civilTodayUtc` on the dashboard.
  const currentMonthISO = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : monthKeyOf(new Date());
  const [y, m] = currentMonthISO.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 1));

  const [rawTxs, categories, recurringRules, exchangeRates, anchorCurrency] = await Promise.all([
    prisma.transaction.findMany({
      where: { date: { gte: from, lt: to } },
      include: { category: true, recurringRule: { select: { name: true } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.category.findMany({ orderBy: { name: 'asc' } }),
    prisma.recurringRule.findMany({
      where: { archived: false },
      orderBy: { name: 'asc' },
    }),
    prisma.exchangeRate.findMany(),
    getAnchorCurrency(),
  ]);

  // Build rate map: 1 foreign = X anchorCurrency (fallback to HUF rates). Used only
  // for rows without a valid lock (legacy/null, or anchor changed mid-flight).
  const rateMap = { HUF: 1, USD: 358.4, EUR: 396.1, GBP: 452.0 };
  for (const row of exchangeRates) {
    if (row.toCurrency === anchorCurrency) {
      rateMap[row.fromCurrency as keyof typeof rateMap] = Number(row.rate);
    }
  }

  // Serialise Prisma Decimal + Date to plain values for client components.
  // `amountAnchor` is the FROZEN converted value: each row uses the rate locked
  // when it was logged, so the ledger column no longer drifts as live rates move.
  const transactions: SerializedTx[] = rawTxs.map((tx: (typeof rawTxs)[number]) => {
    const locked = tx.fxRate !== null && tx.fxAnchor === anchorCurrency;
    const rate = locked ? Number(tx.fxRate) : (rateMap[tx.currency as keyof typeof rateMap] ?? 1);
    return {
      id: tx.id,
      date: tx.date.toISOString().slice(0, 10),
      description: tx.description,
      note: tx.note,
      amount: Number(tx.amount),
      amountAnchor: Number(tx.amount) * rate,
      currency: tx.currency,
      original: originalOf(tx),
      type: tx.type,
      categoryId: tx.categoryId,
      category: {
        id: tx.category.id,
        name: tx.category.name,
        color: tx.category.color,
        kind: tx.category.kind,
        includeInBalance: tx.category.includeInBalance,
      },
      recurringRuleId: tx.recurringRuleId,
      recurringRuleName: tx.recurringRule?.name ?? null,
      coversDueDate: tx.coversDueDate ? tx.coversDueDate.toISOString().slice(0, 10) : null,
      source: tx.source,
      needsReview: tx.needsReview,
    };
  });

  const serialisedCategories: SerializedCategory[] = categories.map((c: (typeof categories)[number]) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    kind: c.kind,
    includeInBalance: c.includeInBalance,
  }));

  const serialisedRules: SerializedRecurringRule[] = recurringRules.map((r: (typeof recurringRules)[number]) => ({
    id: r.id,
    name: r.name,
    cycle: r.cycle,
    cycleInterval: r.cycleInterval,
    kind: r.kind,
    nextDue: r.nextDue.toISOString().slice(0, 10),
    anchorDay: r.anchorDay,
    amount: Number(r.amount),
    currency: r.currency as SerializedRecurringRule['currency'],
    categoryId: r.categoryId,
  }));

  const monthLabel = from.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  // Month-to-month carry-over: the signed net of everything before this month
  // (plus the Settings starting balance, when one applies). Null only when that
  // starting balance has no FX path.
  const opening = await getOpeningBalance(currentMonthISO);

  return (
    <Suspense>
      <TransactionsView
        transactions={transactions}
        categories={serialisedCategories}
        recurringRules={serialisedRules}
        fxRates={rateMap}
        monthLabel={monthLabel}
        currentMonthISO={currentMonthISO}
        anchorCurrency={anchorCurrency}
        openingBalance={opening.opening}
      />
    </Suspense>
  );
}
