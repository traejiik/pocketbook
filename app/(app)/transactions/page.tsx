export const dynamic = 'force-dynamic'

import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { monthKeyOf } from '@/lib/format';
import { originalOf } from '@/lib/foreign-currencies';
import { frozenToAnchor, getAnchorCurrency, getAnchorRates, type Currency } from '@/lib/fx';
import { getOpeningBalance } from '@/lib/aggregations';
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

  const [rawTxs, categories, recurringRules, rates, anchorCurrency] = await Promise.all([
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
    getAnchorRates(),
    getAnchorCurrency(),
  ]);

  // Serialise Prisma Decimal + Date to plain values for client components.
  // `amountAnchor` is the FROZEN converted value: each row uses the rate locked
  // when it was logged, so the ledger column does not drift as live rates move, and
  // null when there is neither a locked nor a current rate.
  const transactions: SerializedTx[] = await Promise.all(rawTxs.map(async (tx) => {
    return {
      id: tx.id,
      date: tx.date.toISOString().slice(0, 10),
      description: tx.description,
      note: tx.note,
      amount: Number(tx.amount),
      amountAnchor: await frozenToAnchor(
        Number(tx.amount),
        tx.currency as Currency,
        tx.fxRate === null ? null : Number(tx.fxRate),
        tx.fxAnchor,
      ),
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
  }));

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
        rates={rates}
        monthLabel={monthLabel}
        currentMonthISO={currentMonthISO}
        anchorCurrency={anchorCurrency}
        openingBalance={opening.opening}
      />
    </Suspense>
  );
}
