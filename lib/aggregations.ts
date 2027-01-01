import { cache } from 'react';
import { prisma } from './prisma';
import { toAnchor, frozenToAnchor } from './fx';
import { CACHE_TAGS, cachedAggregation } from './cache';
import { monthlyEquivalent } from './recurring/dates';
import { civilTodayUtc } from './format';
import { isTxType, signForType } from './transactions/type';
import type { DashboardMonth } from './dashboard/months';
import { buildSavingsSummary, type SavingsGroup, type SavingsSummary } from './savings/summary';

export { getAnchorCurrency } from './fx';
import { Prisma } from '@prisma/client';
import type { Category, RecurringRule } from '@prisma/client';

export type RuleWithCategory = RecurringRule & { category: Category };

// Each heavy read below is wrapped twice, and the layers do different jobs:
//
//   cache(...)              — React per-request memoisation. Dedupes the repeat
//                             calls a single render makes (the app layout and the
//                             dashboard both ask for 30-day renewals).
//   cachedAggregation(...)  — Next.js `unstable_cache`. Survives *between*
//                             requests until a write revalidates its tags.
//
// The `unstable_cache` layer is only applied to the reads that scan rows and then
// run a per-row async FX conversion. Single trivial queries (`getRecentTransactions`,
// `getCategories`, the AI-insight lookups) stay on React `cache` alone — routing
// a `take: 4` query through the incremental cache costs more than it saves.

type FrozenTx = { amount: number | { toString(): string }; currency: string; fxRate: unknown; fxAnchor: string | null };

// The four columns `txToAnchor` reads, and the only ones the money reducers below
// need. Selecting whole rows dragged `id`, `description`, `createdAt` and both
// foreign keys through aggregations that never look at them — roughly two thirds
// of the payload for reads that only convert amounts.
const FX_COLUMNS = { amount: true, currency: true, fxRate: true, fxAnchor: true } as const;

// Convert a transaction to the anchor using its frozen rate (live fallback for
// legacy/null rows). Centralises the Decimal → number coercion every caller needs.
function txToAnchor(t: FrozenTx): Promise<number | null> {
  return frozenToAnchor(
    Math.abs(Number(t.amount)),
    t.currency as 'HUF' | 'USD' | 'EUR' | 'GBP',
    t.fxRate === null || t.fxRate === undefined ? null : Number(t.fxRate),
    t.fxAnchor,
  );
}

async function kpisForRange(start: Date, end: Date) {
  const txs = await prisma.transaction.findMany({
    where: { date: { gte: start, lt: end } },
    select: { ...FX_COLUMNS, type: true, category: { select: { includeInSavings: true } } },
  });

  // `savings` is the month's *net* saving: deposits minus withdrawals, so it can be
  // negative. A withdrawal is never income; it only offsets what was put aside.
  // `setAside` is the same figure for jars (savings categories left out of total
  // savings): not saving, but still money that left, so it comes off Net too.
  let income = 0, expense = 0, savings = 0, withdrawn = 0, setAside = 0, unconvertibleCount = 0;
  for (const t of txs) {
    const amt = await txToAnchor(t);
    if (amt === null) { unconvertibleCount++; continue; }   // no FX path — surfaced, not silently dropped
    if (t.type === 'INCOME')  income  += amt;
    if (t.type === 'EXPENSE') expense += amt;
    if (t.type === 'SAVINGS' || t.type === 'WITHDRAWAL') {
      const moved = t.type === 'SAVINGS' ? amt : -amt;
      if (!t.category.includeInSavings) { setAside += moved; continue; }
      savings += moved;
      if (t.type === 'WITHDRAWAL') withdrawn += amt;
    }
  }

  const net = income - expense - savings - setAside;
  const incomeUsedPct = income > 0 ? Math.max(0, Math.round(((expense + savings + setAside) / income) * 100)) : 0;

  return { income, expense, savings, withdrawn, setAside, net, incomeUsedPct, unconvertibleCount };
}

// `monthKey` is a `YYYY-MM` string (e.g. AiInsight.monthCovered). Boundaries are
// UTC midnight to match how `@db.Date` columns store calendar days.
function monthKeyRange(monthKey: string): { start: Date; end: Date } {
  const [year, month] = monthKey.split('-').map(Number);
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

// First-of-month at UTC midnight, `offset` months from `now`. All date maths
// runs in UTC so boundaries line up with how `@db.Date` columns store calendar
// days — local-timezone constructors would slip a day in positive offsets.
// Callers asking about "now" pass `civilTodayUtc()`, the server's local calendar day
// already encoded as UTC midnight, so the current month flips at local midnight.
function utcMonthStart(now: Date, offset: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
}

// The month boundaries are resolved by the callers and passed in as ISO strings so
// they land in the cache key — a range computed from `new Date()` *inside* the
// cached callback would freeze the current month into the entry.
// Tagged with `categories` because `includeInSavings` splits savings from jars.
const cachedKpisForRange = cachedAggregation(
  ['kpis-for-range-v3'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  (startIso: string, endIso: string) => kpisForRange(new Date(startIso), new Date(endIso)),
);

export const getCurrentMonthKpis = cache(async () => {
  const now = civilTodayUtc();
  return cachedKpisForRange(utcMonthStart(now, 0).toISOString(), utcMonthStart(now, 1).toISOString());
});

export const getLastMonthKpis = cache(async () => {
  const now = civilTodayUtc();
  return cachedKpisForRange(utcMonthStart(now, -1).toISOString(), utcMonthStart(now, 0).toISOString());
});

export const getMonthKpis = cache(async (monthKey: string) => {
  const { start, end } = monthKeyRange(monthKey);
  return cachedKpisForRange(start.toISOString(), end.toISOString());
});

async function expensesByCategoryForRange(start: Date, end: Date) {
  const txs = await prisma.transaction.findMany({
    where: { type: 'EXPENSE', date: { gte: start, lt: end } },
    // Only the two category columns that get denormalised into the result — the
    // joined row is repeated per transaction, so `include` duplicated `id` and
    // `kind` across every row of every category.
    select: {
      ...FX_COLUMNS,
      categoryId: true,
      category: { select: { name: true, color: true } },
    },
  });

  const map = new Map<string, { name: string; color: string; value: number }>();
  for (const t of txs) {
    const amt = await txToAnchor(t);
    if (amt === null) continue;
    const existing = map.get(t.categoryId);
    if (existing) existing.value += amt;
    else map.set(t.categoryId, { name: t.category.name, color: t.category.color, value: amt });
  }

  return [...map.entries()]
    .map(([categoryId, d]) => ({ categoryId, ...d, value: Math.round(d.value) }))
    .sort((a, b) => b.value - a.value);
}

// Category name/colour are denormalised into the result, so category edits have to
// bust this alongside transaction writes.
const cachedExpensesByCategoryForRange = cachedAggregation(
  ['expenses-by-category-for-range'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  (startIso: string, endIso: string) => expensesByCategoryForRange(new Date(startIso), new Date(endIso)),
);

export const getExpensesByCategory = cache(async () => {
  const now = civilTodayUtc();
  return cachedExpensesByCategoryForRange(
    utcMonthStart(now, 0).toISOString(),
    utcMonthStart(now, 1).toISOString(),
  );
});

// The previous month's breakdown labels the dashboard's resting chart while the
// current month has no expenses yet.
export const getLastMonthExpensesByCategory = cache(async () => {
  const now = civilTodayUtc();
  return cachedExpensesByCategoryForRange(
    utcMonthStart(now, -1).toISOString(),
    utcMonthStart(now, 0).toISOString(),
  );
});

export const getMonthExpensesByCategory = cache(async (monthKey: string) => {
  const { start, end } = monthKeyRange(monthKey);
  return cachedExpensesByCategoryForRange(start.toISOString(), end.toISOString());
});

// `Date` and Prisma `Decimal` do not survive the cache's JSON round-trip, so the
// cached read emits plain values and `getUpcomingRenewals` rehydrates the two
// calendar dates its callers call `Date` methods on. `amount` stays a number —
// every consumer already read it through `Number(...)`.
type SerialisedRenewalRule =
  Omit<RuleWithCategory, 'amount' | 'nextDue' | 'installmentEndsOn'> & {
    amount: number;
    nextDue: string;
    installmentEndsOn: string | null;
  };

export type UpcomingRenewalRule =
  Omit<SerialisedRenewalRule, 'nextDue' | 'installmentEndsOn'> & {
    nextDue: Date;
    installmentEndsOn: Date | null;
  };

export type UpcomingRenewal = {
  rule: UpcomingRenewalRule;
  daysAway: number;
  hufEquivalent: number | null;  // null when no FX path exists — never coerce to 0
};

async function upcomingRenewalsFrom(
  todayIso: string,
  daysAhead: number,
): Promise<{ rule: SerialisedRenewalRule; daysAway: number; hufEquivalent: number | null }[]> {
  const today = new Date(todayIso);
  const horizon = new Date(today);
  horizon.setUTCDate(today.getUTCDate() + daysAhead);

  const rules = await prisma.recurringRule.findMany({
    where: {
      kind: 'EXPENSE',
      archived: false,
      nextDue: { gte: today, lte: horizon },
    },
    include: { category: true },
    orderBy: { nextDue: 'asc' },
  });

  return Promise.all(
    rules.map(async (rule) => {
      const hufEquivalent = await toAnchor(
        Math.abs(Number(rule.amount)),
        rule.currency as 'HUF' | 'USD' | 'EUR' | 'GBP',
      );
      const daysAway = Math.round((rule.nextDue.getTime() - today.getTime()) / 86_400_000);
      return {
        rule: {
          ...rule,
          amount: Number(rule.amount),
          nextDue: rule.nextDue.toISOString(),
          installmentEndsOn: rule.installmentEndsOn ? rule.installmentEndsOn.toISOString() : null,
        },
        daysAway,
        hufEquivalent,
      };
    }),
  );
}

// Recurring converts live (rules carry no frozen rate), so this depends on FX too.
const cachedUpcomingRenewals = cachedAggregation(
  ['upcoming-renewals-v2'],
  [CACHE_TAGS.recurring, CACHE_TAGS.categories, CACHE_TAGS.fx],
  upcomingRenewalsFrom,
);

export const getUpcomingRenewals = cache(async (daysAhead: number): Promise<UpcomingRenewal[]> => {
  // `daysAway` is measured from today, so today's date is part of the cache key:
  // entries roll over at the server's local midnight instead of going stale by a day.
  const today = civilTodayUtc();

  const rows = await cachedUpcomingRenewals(today.toISOString(), daysAhead);

  return rows.map(({ rule, daysAway, hufEquivalent }) => ({
    rule: {
      ...rule,
      nextDue: new Date(rule.nextDue),
      installmentEndsOn: rule.installmentEndsOn ? new Date(rule.installmentEndsOn) : null,
    },
    daysAway,
    hufEquivalent,
  }));
});

export const getRecentTransactions = cache(async (limit: number) => {
  return prisma.transaction.findMany({
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: limit,
    include: { category: true },
  });
});

// Bucket key for a `@db.Date` value. Prisma hands those back as UTC midnight, so
// reading the UTC parts is what lines a row up with the UTC month boundaries above.
function utcMonthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
}

// `latestMonthIso` is the first-of-month UTC boundary the window ends on, passed in
// by the caller so the window is pinned by the cache key rather than by `new Date()`.
//
// One query spans the whole window and the months are split in memory. Fetching
// per month inside the loop meant `months` sequential round-trips (the `await`
// suspends the loop body, so query n+1 does not leave the process until query n
// has returned) over disjoint slices of one table — the same rows, N times the
// latency.
async function monthlyTrendFrom(latestMonthIso: string, months: number) {
  const latest = new Date(latestMonthIso);
  const windowStart = utcMonthStart(latest, -(months - 1));
  const windowEnd = utcMonthStart(latest, 1);

  // Seed a slot per month up front so months with no transactions still emit a
  // zero point rather than dropping out of the chart. Insertion order is oldest →
  // newest, which is the order the chart renders in. `count` lets the chart tell a
  // month that netted to zero from one with no rows at all, which it draws as a
  // placeholder instead of a bar.
  const buckets = new Map<string, { month: string; net: number; count: number }>();
  for (let i = months - 1; i >= 0; i--) {
    const d = utcMonthStart(latest, -i);
    buckets.set(utcMonthKey(d), {
      month: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }),
      net: 0,
      count: 0,
    });
  }

  const txs = await prisma.transaction.findMany({
    where: { date: { gte: windowStart, lt: windowEnd } },
    // `date` is read here rather than inferred from the `where`, because the
    // months are bucketed in memory now (see above) instead of per query.
    select: { ...FX_COLUMNS, type: true, date: true },
  });

  for (const t of txs) {
    const bucket = buckets.get(utcMonthKey(t.date));
    if (!bucket) continue;   // outside the window; the `where` already excludes these
    bucket.count++;          // before conversion, so an unconvertible row still marks the month as having data
    const amt = await txToAnchor(t);
    if (amt === null) continue;
    bucket.net += signForType(t.type) * amt;
  }

  return [...buckets.values()].map((b) => ({ month: b.month, net: Math.round(b.net), count: b.count }));
}

const cachedMonthlyTrend = cachedAggregation(
  ['monthly-trend'],
  [CACHE_TAGS.transactions, CACHE_TAGS.fx],
  monthlyTrendFrom,
);

export const getMonthlyTrend = cache(async (months: number) => {
  const now = civilTodayUtc();
  return cachedMonthlyTrend(utcMonthStart(now, 0).toISOString(), months);
});

// Same window maths as `getMonthlyTrend`, but ending at an explicit `YYYY-MM`
// rather than at today. The AI insight can be generated for a past month (the
// cron run on the 1st summarises the month that just ended, and the month picker
// reaches further back), and a trend pinned to *today* would compare that month
// against a baseline it is not part of. Shares `cachedMonthlyTrend`, so this adds
// no query — only a different `latestMonthIso` cache key.
export const getMonthTrend = cache(async (monthKey: string, months: number) => {
  return cachedMonthlyTrend(monthKeyRange(monthKey).start.toISOString(), months);
});

export type MonthExpenseHighlights = {
  expenseCount: number;
  largest: { description: string; category: string; amount: number; date: string }[];
  /** Per category: how many expense rows, and the largest of them. */
  byCategory: {
    category: string;
    count: number;
    /** `recurring`: generated by a recurring rule, so a commitment rather than a one-off. */
    largest: { description: string; amount: number; date: string; recurring: boolean };
  }[];
};

// The single biggest expenses of a month, plus how many expense rows it had.
// Category totals alone cannot explain a bad month — "Electronics: 240 000 Ft" is
// one purchase or twenty, and the advice differs. `expenseCount` also drives the
// `sparse` verdict, so a month with three rows is not written up as a trend.
// `byCategory` answers the same question for one category: the insight story
// needs to know whether a category's rise was one purchase or many, and the
// month's overall top three only covers categories that happen to hold them.
async function monthExpenseHighlights(
  start: Date,
  end: Date,
  limit: number,
): Promise<MonthExpenseHighlights> {
  const txs = await prisma.transaction.findMany({
    where: { type: 'EXPENSE', date: { gte: start, lt: end } },
    select: {
      ...FX_COLUMNS,
      description: true,
      date: true,
      recurringRuleId: true,
      category: { select: { name: true } },
    },
  });

  const converted: (MonthExpenseHighlights['largest'][number] & { recurring: boolean })[] = [];
  for (const t of txs) {
    const amt = await txToAnchor(t);
    if (amt === null) continue;
    converted.push({
      description: t.description,
      category: t.category.name,
      amount: Math.round(amt),
      // `Date` does not survive the cache's JSON round-trip, so it is serialised
      // here inside the cached callback (see the header note on `getUpcomingRenewals`).
      date: t.date.toISOString(),
      recurring: t.recurringRuleId !== null,
    });
  }

  converted.sort((a, b) => b.amount - a.amount);

  // `converted` is sorted, so the first row seen for a category is its largest.
  const byCategory = new Map<string, MonthExpenseHighlights['byCategory'][number]>();
  for (const t of converted) {
    const seen = byCategory.get(t.category);
    if (seen) seen.count++;
    else {
      byCategory.set(t.category, {
        category: t.category,
        count: 1,
        largest: { description: t.description, amount: t.amount, date: t.date, recurring: t.recurring },
      });
    }
  }

  return {
    expenseCount: txs.length,
    largest: converted.slice(0, limit).map(({ recurring: _recurring, ...row }) => row),
    byCategory: [...byCategory.values()],
  };
}

// `-v2`: the result gained `byCategory`. A new key keeps an entry cached in the
// old shape from being read back without it.
const cachedMonthExpenseHighlights = cachedAggregation(
  ['month-expense-highlights-v2'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  (startIso: string, endIso: string, limit: number) =>
    monthExpenseHighlights(new Date(startIso), new Date(endIso), limit),
);

export const getMonthExpenseHighlights = cache(
  async (monthKey: string, limit: number): Promise<MonthExpenseHighlights> => {
    const { start, end } = monthKeyRange(monthKey);
    return cachedMonthExpenseHighlights(start.toISOString(), end.toISOString(), limit);
  },
);

export const getRecurringRules = cache(async () => {
  return prisma.recurringRule.findMany({
    where: { archived: false },
    include: { category: true, _count: { select: { transactions: true } } },
    orderBy: { nextDue: 'asc' },
  });
});

export const getArchivedRecurringRules = cache(async () => {
  return prisma.recurringRule.findMany({
    where: { archived: true },
    include: { category: true, _count: { select: { transactions: true } } },
    orderBy: { name: 'asc' },
  });
});

export const getCategories = cache(async () => {
  return prisma.category.findMany({ orderBy: { name: 'asc' } });
});

// Postgres hands `numeric` and `bigint` back as strings rather than JS numbers, so
// both aggregates are coerced at the point of use. `total` is already absolute.
type CategoryStatGroup = {
  categoryId: string;
  type: string;
  currency: string;
  fxRate: unknown;
  fxAnchor: string | null;
  total: string;   // SUM(ABS(amount)) — numeric
  n: string;       // COUNT(*)         — bigint
};

// One row per (category, currency, locked rate) rather than one row per
// transaction. Two things make that collapse sound:
//
//   * `ABS()` has to be *inside* the `SUM`. `amount` is stored signed, and the
//     sign is not reliable: Server Actions normalise it by type, but CSV import
//     writes whatever the file carried, so a single category can hold EXPENSE
//     rows of both signs (the dev database does). `Math.abs(sum)` and
//     `sum(Math.abs)` then disagree — the naive `groupBy` + `_sum` version of
//     this measured 5.7% off. Prisma's `groupBy` cannot express `SUM(ABS(...))`,
//     which is the whole reason this one read drops to raw SQL. Nothing is
//     interpolated into the template, so there is no injection surface.
//   * Conversion is linear in the amount, so converting a group total is the same
//     figure as converting each row and adding — and Postgres sums `numeric`
//     exactly, where the per-row JS loop accumulated float error.
//
// The grouping is what bounds this read: anchor-currency rows all share
// `fxRate = 1` and collapse to one row per category no matter how long the
// history gets. Only foreign-currency rows keep their own locked rate.
async function categoriesWithStats() {
  const cats = await prisma.category.findMany({ orderBy: { name: 'asc' } });
  const groups = await prisma.$queryRaw<CategoryStatGroup[]>`
    SELECT "categoryId", "type", "currency", "fxRate", "fxAnchor",
           SUM(ABS("amount")) AS total,
           COUNT(*)           AS n
    FROM "Transaction"
    GROUP BY "categoryId", "type", "currency", "fxRate", "fxAnchor"
  `;

  const countMap = new Map<string, number>();
  const sumMap = new Map<string, number>();
  for (const g of groups) {
    // Counted before conversion, so an unconvertible group still shows up in the
    // "N txns" line and in the delete-with-replacement prompt.
    countMap.set(g.categoryId, (countMap.get(g.categoryId) ?? 0) + Number(g.n));
    const converted = await txToAnchor({ ...g, amount: g.total });
    if (converted === null) continue;
    // A withdrawal takes from its savings pot, so a SAVINGS category's total is its
    // balance (deposits − withdrawals); every other category only holds one type.
    const signed = g.type === 'WITHDRAWAL' ? -converted : converted;
    sumMap.set(g.categoryId, (sumMap.get(g.categoryId) ?? 0) + signed);
  }

  return cats.map((c) => ({
    ...c,
    txCount: countMap.get(c.id) ?? 0,
    txTotalHUF: Math.round(sumMap.get(c.id) ?? 0),
  }));
}

// All-time, so this is the read that benefits most from caching as history grows.
// `Category` has no date columns and both aggregates are coerced to numbers above
// (a raw `bigint` would not survive `JSON.stringify`), so the result is JSON-safe.
const cachedCategoriesWithStats = cachedAggregation(
  ['categories-with-stats-v4'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  categoriesWithStats,
);

export const getCategoriesWithStats = cache(() => cachedCategoriesWithStats());

// ── Month-to-month carry-over ───────────────────────────────────────────────
//
// Nothing stores a running balance. The balance a month opens with is *derived*:
// the signed sum of every transaction dated before its first day (a prefix sum),
// plus the optional starting balance from Settings. Deriving it means an edit to
// any past month corrects every later month for free, where a stored figure would
// have to be re-posted.

type SignedNetGroup = {
  type: string;
  currency: string;
  fxRate: unknown;
  fxAnchor: string | null;
  total: string;   // SUM(ABS(amount)) — numeric
  n: string;       // COUNT(*)         — bigint
};

// Signed net (income + withdrawals − expense − savings) of every transaction in
// `[startDay, endDay)`, or of all history before `endDay` when `startDay` is null.
// Only categories with `includeInBalance` count: this is the balance's own net,
// not the month's reported Net (KPIs and trend keep every category).
// Grouped by (type, currency, locked rate) with `ABS()` inside the `SUM`, for the
// reasons documented above `categoriesWithStats`: the row count stays bounded as
// history grows, and the stored sign is not reliable. Day bounds are `YYYY-MM-DD`
// strings cast to `date` in SQL so the comparison never passes through the
// session timezone.
async function cumulativeNetBetween(
  startDay: string | null,
  endDay: string,
): Promise<{ net: number; unconvertibleCount: number }> {
  const lowerBound = startDay ? Prisma.sql`AND t."date" >= ${startDay}::date` : Prisma.empty;
  const groups = await prisma.$queryRaw<SignedNetGroup[]>`
    SELECT t."type", t."currency", t."fxRate", t."fxAnchor",
           SUM(ABS(t."amount")) AS total,
           COUNT(*)             AS n
    FROM "Transaction" t
    JOIN "Category" c ON c."id" = t."categoryId"
    WHERE c."includeInBalance" AND t."date" < ${endDay}::date ${lowerBound}
    GROUP BY t."type", t."currency", t."fxRate", t."fxAnchor"
  `;

  let net = 0, unconvertibleCount = 0;
  for (const g of groups) {
    const converted = await txToAnchor({ ...g, amount: g.total });
    if (converted === null) { unconvertibleCount += Number(g.n); continue; }
    if (isTxType(g.type)) net += signForType(g.type) * converted;
  }

  return { net, unconvertibleCount };
}

// Both bounds are arguments so they land in the cache key; the Settings starting
// balance is added *outside* the cache, so a Settings edit needs no tag of its own.
// Tagged with `categories` because toggling a category's `includeInBalance`
// changes the sum without touching a single transaction.
const cachedCumulativeNet = cachedAggregation(
  ['cumulative-net-v3'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  cumulativeNetBetween,
);

export type OpeningBalance = {
  /** Balance the month opens with, in the anchor. Null only when the Settings starting balance has no FX path. */
  opening: number | null;
  /** The ledger's contribution (signed net of prior transactions) before the starting balance is added. */
  carriedFromLedger: number;
  /** The Settings starting balance converted to the anchor; null when unset or unconvertible. */
  startingBalance: number | null;
  /** Prior transactions with no FX path — excluded from `opening`, never coerced to zero. */
  unconvertibleCount: number;
};

function dayKeyUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * What `monthKey` (`YYYY-MM`) opens with.
 *
 * With no starting balance configured: the signed net of all history before the
 * month. With one configured at `openingBalanceMonth`, and `monthKey` at or after
 * it: the starting balance plus the net of transactions from that month up to
 * `monthKey`; earlier rows are excluded because the starting balance already
 * represents them. For months *before* the configured month the starting balance
 * does not apply and the all-history sum is used.
 */
export const getOpeningBalance = cache(async (monthKey: string): Promise<OpeningBalance> => {
  const settings = await prisma.appSettings.findUnique({
    where: { id: 'singleton' },
    select: { openingBalance: true, openingBalanceCurrency: true, openingBalanceMonth: true },
  });
  const monthStart = monthKeyRange(monthKey).start;

  const effectiveMonth = settings?.openingBalanceMonth ?? null;
  const applies = effectiveMonth !== null && effectiveMonth <= monthKey;   // `YYYY-MM` sorts lexically
  const lower = applies ? dayKeyUtc(monthKeyRange(effectiveMonth).start) : null;

  const ledger = await cachedCumulativeNet(lower, dayKeyUtc(monthStart));

  let startingBalance: number | null = null;
  if (applies && settings) {
    // Live conversion, like recurring rules — a single figure with no lock (AGENTS.md §9).
    startingBalance = await toAnchor(
      Number(settings.openingBalance),
      settings.openingBalanceCurrency as 'HUF' | 'USD' | 'EUR' | 'GBP',
    );
  }

  const opening = applies
    ? (startingBalance === null ? null : startingBalance + ledger.net)
    : ledger.net;

  return {
    opening: opening === null ? null : Math.round(opening),
    carriedFromLedger: Math.round(ledger.net),
    startingBalance: startingBalance === null ? null : Math.round(startingBalance),
    unconvertibleCount: ledger.unconvertibleCount,
  };
});

// Keyed by the same UTC months as `getCurrentMonthKpis`, so `opening + kpis.net`
// on the dashboard describes one and the same month.
function utcMonthKeyAt(now: Date, offset: number): string {
  const d = utcMonthStart(now, offset);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const getCurrentMonthOpeningBalance = cache(async (): Promise<OpeningBalance> =>
  getOpeningBalance(utcMonthKeyAt(civilTodayUtc(), 0)),
);

/**
 * How much `monthKey`'s own transactions move the running balance: its signed net
 * over categories that count toward the balance. Equals the month's KPI net when
 * no category is excluded. Month-end balance is `opening + balanceMonthNet`.
 */
export const getBalanceMonthNet = cache(async (monthKey: string): Promise<number> => {
  const { start, end } = monthKeyRange(monthKey);
  const { net } = await cachedCumulativeNet(dayKeyUtc(start), dayKeyUtc(end));
  return Math.round(net);
});

export const getCurrentMonthBalanceNet = cache(async (): Promise<number> =>
  getBalanceMonthNet(utcMonthKeyAt(civilTodayUtc(), 0)),
);

/**
 * Month-end running balance for each of the last `months` months (oldest first),
 * for the dashboard Balance hero. Each point is that month's own opening plus its
 * net, rather than one opening plus a cumulative sum: when the Settings starting
 * month falls inside the window, the months before it open from all history and
 * the months from it open at the starting balance, and only per-month openings
 * reproduce that jump faithfully. The net added is the balance's own
 * (`getBalanceMonthNet`, which leaves out categories excluded from the balance),
 * not the trend's reported net. Every read is already cached (`monthly-trend`,
 * `cumulative-net`), and the current month's opening is shared with the page via
 * React `cache`. `balance` is null for a month whose starting balance has no FX path.
 */
export type BalancePoint = { month: string; balance: number | null };

export const getBalanceTrend = cache(async (months: number): Promise<BalancePoint[]> => {
  const now = civilTodayUtc();
  const keys = Array.from({ length: months }, (_, i) => utcMonthKeyAt(now, i - (months - 1)));
  const [trend, openings, nets] = await Promise.all([
    getMonthlyTrend(months),
    Promise.all(keys.map((k) => getOpeningBalance(k))),
    Promise.all(keys.map((k) => getBalanceMonthNet(k))),
  ]);
  return trend.map((t, i) => {
    const opening = openings[i].opening;
    return { month: t.month, balance: opening === null ? null : Math.round(opening + nets[i]) };
  });
});

/**
 * The last `count` months for the Dashboard, oldest first and the current one last, so
 * choosing a month there needs no request. Composed from the per-month reads, which are
 * cached and tagged already. Each balance is that month's own opening plus its net rather
 * than one running sum: a starting balance set inside the window makes the months before it
 * open from all history.
 */
export const getDashboardMonths = cache(async (count: number): Promise<DashboardMonth[]> => {
  const now = civilTodayUtc();
  const keys = Array.from({ length: count }, (_, i) => utcMonthKeyAt(now, i - (count - 1)));
  return Promise.all(keys.map(async (key) => {
    const [kpis, categories, { opening, unconvertibleCount }, balanceNet] = await Promise.all([
      getMonthKpis(key),
      getMonthExpensesByCategory(key),
      getOpeningBalance(key),
      getBalanceMonthNet(key),
    ]);
    return {
      key,
      income: kpis.income,
      expense: kpis.expense,
      savings: kpis.savings,
      setAside: kpis.setAside,
      net: kpis.net,
      incomeUsedPct: kpis.incomeUsedPct,
      balance: opening === null ? null : opening + balanceNet,
      balanceNet,
      categories,
      unconvertible: kpis.unconvertibleCount + unconvertibleCount,
    };
  }));
});

/**
 * `YYYY-MM` of the most recent transaction, or null when the ledger is empty.
 *
 * Read from UTC parts: `@db.Date` values come back as UTC midnight, and local
 * parts would roll back a day — and sometimes a month — in negative offsets.
 * Single trivial query, so React `cache` alone (see the header note).
 */
export const getLatestTransactionMonth = cache(async (): Promise<string | null> => {
  const latest = await prisma.transaction.findFirst({
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  if (!latest) return null;
  const d = latest.date;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
});

export const getLastAiInsight = cache(async () => {
  return prisma.aiInsight.findFirst({ orderBy: { generatedAt: 'desc' } });
});

export const getAiInsightCount = cache(async () => {
  return prisma.aiInsight.count();
});

export type RecurringBudgetSummary = {
  monthlyIncome: number
  monthlyExpenses: number
  monthlySavings: number
  netUsable: number
  expenseRatio: number           // monthlyExpenses / monthlyIncome, clamped 0–1
  hasNormalisedCadences: boolean
  expensesByCategory: { categoryId: string; name: string; color: string; amount: number }[]
}

async function recurringBudgetSummary(): Promise<RecurringBudgetSummary> {
  const rules = await prisma.recurringRule.findMany({
    where: { archived: false },
    include: { category: true },
  })

  let monthlyIncome = 0, monthlyExpenses = 0, monthlySavings = 0
  let hasNormalisedCadences = false
  const expenseCatMap = new Map<string, { name: string; color: string; amount: number }>()

  for (const rule of rules) {
    const normalised = monthlyEquivalent(Number(rule.amount), rule)
    const amt = await toAnchor(normalised, rule.currency as 'HUF' | 'USD' | 'EUR' | 'GBP')
    if (amt === null) continue
    if (rule.cycle !== 'MONTHLY' || rule.cycleInterval !== 1) hasNormalisedCadences = true
    if (rule.category.kind === 'INCOME') {
      monthlyIncome += amt
    } else if (rule.category.kind === 'EXPENSE') {
      monthlyExpenses += amt
      const existing = expenseCatMap.get(rule.categoryId)
      if (existing) existing.amount += amt
      else expenseCatMap.set(rule.categoryId, { name: rule.category.name, color: rule.category.color, amount: amt })
    } else if (rule.category.kind === 'SAVINGS') {
      monthlySavings += amt
    }
  }

  const netUsable    = monthlyIncome - monthlyExpenses - monthlySavings
  const expenseRatio = monthlyIncome > 0 ? Math.min(monthlyExpenses / monthlyIncome, 1) : 0

  const expensesByCategory = [...expenseCatMap.entries()]
    .map(([categoryId, details]) => ({ categoryId, ...details }))
    .sort((a, b) => b.amount - a.amount)

  return {
    monthlyIncome,
    monthlyExpenses,
    monthlySavings,
    netUsable,
    expenseRatio,
    hasNormalisedCadences,
    expensesByCategory,
  }
}

// Recurring rules convert at the live rate (no frozen lock), so FX moves this.
const cachedRecurringBudgetSummary = cachedAggregation(
  ['recurring-budget-summary-v2'],
  [CACHE_TAGS.recurring, CACHE_TAGS.categories, CACHE_TAGS.fx],
  recurringBudgetSummary,
)

export const getRecurringBudgetSummary = cache(
  (): Promise<RecurringBudgetSummary> => cachedRecurringBudgetSummary(),
)

// ── Savings ────────────────────────────────────────────────────────────────
//
// Every SAVINGS deposit and WITHDRAWAL, grouped by (month, pot, type, currency,
// locked rate) with `ABS()` inside the `SUM` — the same bounded-rows pattern as
// `categoriesWithStats` — then converted and summed in `buildSavingsSummary`.
// Savings history is low-volume, but grouping keeps this flat as it grows.

type SavingsStatGroup = {
  month: string;
  categoryId: string;
  type: 'SAVINGS' | 'WITHDRAWAL';
  currency: string;
  fxRate: unknown;
  fxAnchor: string | null;
  total: string;   // SUM(ABS(amount)) — numeric
  n: string;       // COUNT(*)         — bigint
};

async function savingsSummary(todayMonth: string): Promise<SavingsSummary> {
  const [pots, groups] = await Promise.all([
    prisma.category.findMany({ where: { kind: 'SAVINGS' }, select: { id: true, name: true, color: true, includeInSavings: true }, orderBy: { name: 'asc' } }),
    prisma.$queryRaw<SavingsStatGroup[]>`
      SELECT to_char(t."date", 'YYYY-MM') AS month, t."categoryId", t."type"::text AS type,
             t."currency", t."fxRate", t."fxAnchor",
             SUM(ABS(t."amount")) AS total,
             COUNT(*)             AS n
      FROM "Transaction" t
      WHERE t."type" IN ('SAVINGS', 'WITHDRAWAL')
      GROUP BY 1, 2, 3, 4, 5, 6
    `,
  ]);

  const converted: SavingsGroup[] = [];
  for (const g of groups) {
    converted.push({
      month: g.month,
      categoryId: g.categoryId,
      type: g.type,
      amount: await txToAnchor({ ...g, amount: g.total }),
      n: Number(g.n),
    });
  }
  return buildSavingsSummary(converted, pots, todayMonth);
}

// The current month is an argument so it lands in the cache key (rule 5c). The
// result is plain numbers and strings, so it survives the JSON round trip as is.
const cachedSavingsSummary = cachedAggregation(
  ['savings-summary-v2'],
  [CACHE_TAGS.transactions, CACHE_TAGS.categories, CACHE_TAGS.fx],
  savingsSummary,
);

// `YYYY-MM` (1-based, zero-padded) to match the SQL `to_char` keys — not
// `utcMonthKey`, which is an internal zero-based bucket id.
function isoMonthKeyUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const getSavingsSummary = cache(() => cachedSavingsSummary(isoMonthKeyUtc(civilTodayUtc())));

/** Each savings pot's balance, for the transaction sheet's withdraw picker. */
export const getPotBalances = cache(async () => (await getSavingsSummary()).pots);
