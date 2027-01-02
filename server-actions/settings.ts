'use server';

import * as z from 'zod';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { FrankfurterError, fetchFrankfurterRate, syncAllAutoRates } from '@/lib/frankfurter';
import { loadRates } from '@/lib/settings/rates';
import { findRate, rateIndex, trackedCurrencies, type RateRow } from '@/lib/fx-path';
import { CACHE_TAGS, revalidateFinanceTags } from '@/lib/cache';
import { NOTES_PER_MONTH, type NotesPerMonth } from '@/lib/checkpoints';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { hashPassword, passwordSchema, passwordUpdate } from '@/lib/owner/password';

const log = logger('settings');

// Somebody is waiting on the button.
const RATE_TIMEOUT_MS = 5_000;

type Done = { ok: true } | { error: string };

const currencySchema = z.enum(['HUF', 'USD', 'EUR', 'GBP']);
// Any tracked currency has a rate, not only the four an amount can be entered in.
const codeSchema = z.string().regex(/^[A-Z]{3}$/);
// What the column holds: six decimals, eight digits before them.
const rateSchema = z.number().min(0.000001).lt(100_000_000);

function writeRate(from: string, to: string, rate: number, mode: 'AUTO' | 'MANUAL', provider: string | null = null) {
  return prisma.exchangeRate.upsert({
    where: { fromCurrency_toCurrency: { fromCurrency: from, toCurrency: to } },
    update: { rate, mode, provider, updatedAt: new Date() },
    create: { fromCurrency: from, toCurrency: to, rate, mode, provider },
  });
}

/**
 * Change the currency every total is in. Each transaction's rate is frozen against
 * the main currency, so this is the one moment history is converted again, at today's
 * rates; afterwards it is frozen again. All of it is one transaction: a currency set
 * without its rates would drop past transactions out of the totals. Recurring rules
 * convert live and have nothing stored.
 */
export async function setAnchorCurrency(code: string): Promise<Done> {
  await requireAuthenticatedUser();
  const next = currencySchema.parse(code);
  const { anchor, rows } = await loadRates();
  if (next === anchor) return { ok: true };
  const timer = log.start('anchor currency change', { from: anchor, to: next });

  // The old currency needs a way to the new one. The others can follow through it.
  const added: RateRow[] = [];
  const now = new Date().toISOString();
  const index = rateIndex(rows);
  let bridge = findRate(index, anchor, next);
  if (bridge === null) {
    const back = rows.find((r) => r.from === next && r.to === anchor);
    if (back) {
      added.push({ from: anchor, to: next, rate: 1 / back.rate, mode: back.mode, updatedAt: now });
    } else {
      try {
        const rate = await fetchFrankfurterRate(anchor, next, { timeoutMs: RATE_TIMEOUT_MS });
        added.push({ from: anchor, to: next, rate, mode: 'AUTO', updatedAt: now });
      } catch (err) {
        timer.fail(err);
        return { error: `Could not get a rate for ${next}. Nothing has changed. Try again in a moment.` };
      }
    }
    bridge = added[0].rate;
    index.set(`${anchor}:${next}`, bridge);
  }

  // A rate of its own for every other currency, so none depends on the old one staying.
  for (const t of trackedCurrencies([...rows, ...added], next)) {
    if (!t.direct && t.rate !== null) added.push({ from: t.code, to: next, rate: t.rate, mode: t.mode, updatedAt: now });
  }

  const used = await prisma.transaction.findMany({ distinct: ['currency'], select: { currency: true } });
  await prisma.$transaction([
    ...added.map((r) => writeRate(r.from, r.to, r.rate, r.mode)),
    ...used.map(({ currency }) => {
      const rate = findRate(index, currency, next);
      return rate !== null
        ? prisma.transaction.updateMany({ where: { currency }, data: { fxRate: rate, fxAnchor: next } })
        // No longer tracked: what it was worth in the old currency is converted instead.
        : prisma.transaction.updateMany({
            where: { currency, fxAnchor: anchor },
            data: { fxRate: { multiply: bridge }, fxAnchor: next },
          });
    }),
    prisma.appSettings.update({ where: { id: 'singleton' }, data: { anchorCurrency: next } }),
  ]);

  timer.ok({ relockedCurrencies: used.length, addedRates: added.length });
  // The main currency moved *and* every transaction was locked to it again, so both
  // the FX and the transaction reads are now wrong.
  revalidateFinanceTags(CACHE_TAGS.fx, CACHE_TAGS.transactions);
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** The stored rates, when this is a currency that can be changed. */
async function findTracked(code: string): Promise<{ error: string } | { anchor: string; rows: RateRow[] }> {
  if (!codeSchema.safeParse(code).success) return { error: 'Enter a valid 3-letter currency code.' };
  const { anchor, rows } = await loadRates();
  if (code === anchor) return { error: `${code} is your main currency.` };
  if (!rows.some((r) => r.from === code || r.to === code)) return { error: `${code} is not tracked.` };
  return { anchor, rows };
}

function rateChanged() {
  revalidateFinanceTags(CACHE_TAGS.fx);
  revalidatePath('/', 'layout');
}

/** Set a currency's rate by hand. The daily update leaves it alone from then on. */
export async function setManualRate(code: string, rate: number): Promise<Done> {
  await requireAuthenticatedUser();
  if (!rateSchema.safeParse(rate).success) return { error: 'Enter a rate above zero.' };
  const found = await findTracked(code);
  if ('error' in found) return found;
  await writeRate(code, found.anchor, rate, 'MANUAL');
  log.info('exchange rate set', { pair: `${code}/${found.anchor}`, rate, mode: 'MANUAL' });
  rateChanged();
  return { ok: true };
}

/** Go back to the daily rate. It is fetched now, so a rate set by hand never passes for it. */
export async function followDailyRate(code: string): Promise<Done> {
  await requireAuthenticatedUser();
  const found = await findTracked(code);
  if ('error' in found) return found;
  let rate: number;
  try {
    rate = await fetchFrankfurterRate(code, found.anchor, { timeoutMs: RATE_TIMEOUT_MS });
  } catch (err) {
    log.warn('daily rate unavailable', { pair: `${code}/${found.anchor}`, err });
    return { error: `Could not get today\u2019s rate for ${code}. Try again in a moment.` };
  }
  await writeRate(code, found.anchor, rate, 'AUTO', 'frankfurter.dev');
  log.info('exchange rate set', { pair: `${code}/${found.anchor}`, rate, mode: 'AUTO' });
  rateChanged();
  return { ok: true };
}

/**
 * Track a currency at its real rate, kept up to date automatically. Without a rate
 * nothing is added: a stand-in would silently convert every amount wrongly.
 */
export async function addTrackedCurrency(code: string): Promise<Done> {
  await requireAuthenticatedUser();
  if (!/^[A-Z]{3}$/.test(code)) return { error: 'Enter a valid 3-letter currency code.' };

  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  const anchor = settings?.anchorCurrency ?? 'HUF';
  if (code === anchor) return { error: `${code} is already your main currency.` };

  const pair = { fromCurrency: code, toCurrency: anchor };
  const tracked = await prisma.exchangeRate.findUnique({
    where: { fromCurrency_toCurrency: pair },
    select: { id: true },
  });
  if (tracked) return { error: `${code} is already tracked.` };

  let rate: number;
  try {
    rate = await fetchFrankfurterRate(code, anchor, { timeoutMs: RATE_TIMEOUT_MS });
  } catch (err) {
    log.warn('currency not tracked', { pair: `${code}/${anchor}`, err });
    // 404 and 422 are answers about the currency itself; anything else may pass.
    const unknown = err instanceof FrankfurterError && (err.status === 404 || err.status === 422);
    return {
      error: unknown
        ? `There is no exchange rate for ${code}.`
        : `Could not get a rate for ${code}. Try again in a moment.`,
    };
  }

  await prisma.exchangeRate.create({
    data: { ...pair, rate, mode: 'AUTO', provider: 'frankfurter.dev' },
  });
  log.info('currency tracked', { currency: code, anchor, rate });
  // Amounts that had no rate until now convert on every page.
  revalidateFinanceTags(CACHE_TAGS.fx);
  revalidatePath('/', 'layout');
  return { ok: true };
}

/**
 * Stop tracking a currency, in both directions. Another one may have been converted
 * through it, so that one first gets a rate of its own.
 */
export async function removeTrackedCurrency(code: string): Promise<Done> {
  await requireAuthenticatedUser();
  const found = await findTracked(code);
  if ('error' in found) return found;
  const { anchor, rows } = found;
  const kept = trackedCurrencies(rows, anchor).filter((t) => t.code !== code && !t.direct && t.rate !== null);
  await prisma.$transaction([
    ...kept.map((t) => writeRate(t.code, anchor, t.rate!, t.mode)),
    prisma.exchangeRate.deleteMany({ where: { OR: [{ fromCurrency: code }, { toCurrency: code }] } }),
  ]);
  log.info('currency untracked', { currency: code, anchor });
  rateChanged();
  return { ok: true };
}

export async function setFxAutoSync(enabled: boolean) {
  await requireAuthenticatedUser();
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { fxAutoSync: enabled },
  });
  log.info('setting changed', { setting: 'fxAutoSync', value: enabled });
  revalidatePath('/settings', 'layout');
}

/** Whether the sign-in page shows the owner's whole email, or only its first letter and domain. */
export async function setShowFullEmail(on: boolean) {
  await requireAuthenticatedUser();
  const showFullEmail = z.boolean().parse(on);
  await prisma.appSettings.update({ where: { id: 'singleton' }, data: { showFullEmail } });
  log.info('setting changed', { setting: 'showFullEmail', value: showFullEmail });
  revalidatePath('/settings', 'layout');
}

/** How many insights are written each month on their own. 0 is off. */
export async function setInsightsPerMonth(n: NotesPerMonth) {
  await requireAuthenticatedUser();
  const insightsPerMonth = z.literal(NOTES_PER_MONTH).parse(n);
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { insightsPerMonth },
  });
  log.info('setting changed', { setting: 'insightsPerMonth', value: insightsPerMonth });
  revalidatePath('/settings', 'layout');
}

const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');
const openingBalanceSchema = z.object({
  amount: z.number().finite(),
  currency: currencySchema,
  month: monthKeySchema,
});

// The starting point for month-to-month carry-over: the balance held on the first
// day of `month`. Read by `getOpeningBalance` in lib/aggregations.ts, which adds it
// *outside* the cached ledger scan — so no `revalidateFinanceTags` is needed here,
// only the route cache. Amounts are stored as entered; conversion to the anchor
// happens live at read time.
export async function setOpeningBalance(input: { amount: number; currency: string; month: string }) {
  await requireAuthenticatedUser();
  const { amount, currency, month } = openingBalanceSchema.parse(input);
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { openingBalance: amount, openingBalanceCurrency: currency, openingBalanceMonth: month },
  });
  log.info('setting changed', { setting: 'openingBalance', amount, currency, month });
  revalidatePath('/', 'layout');
}

export async function clearOpeningBalance() {
  await requireAuthenticatedUser();
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { openingBalance: 0, openingBalanceMonth: null },
  });
  log.info('setting changed', { setting: 'openingBalance', cleared: true });
  revalidatePath('/', 'layout');
}

/** Which expense category's rules Recurring groups as subscriptions. */
export async function setSubscriptionsCategory(id: string): Promise<Done> {
  await requireAuthenticatedUser();
  const category = await prisma.category.findUnique({ where: { id: z.string().parse(id) }, select: { kind: true } });
  if (category?.kind !== 'EXPENSE') return { error: 'Pick an expense category.' };
  await prisma.appSettings.update({ where: { id: 'singleton' }, data: { subscriptionsCategoryId: id } });
  log.info('setting changed', { setting: 'subscriptionsCategoryId', value: id });
  revalidatePath('/settings', 'layout');
  revalidatePath('/recurring');
  return { ok: true };
}

export async function setOllamaModel(model: string) {
  await requireAuthenticatedUser();
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { ollamaModel: model },
  });
  // The model in use is the first thing to check when insight output changes
  // character, so the switch itself is worth a line.
  log.info('setting changed', { setting: 'ollamaModel', value: model });
  revalidatePath('/settings', 'layout');
}

export async function changePassword(input: { current: string; next: string }) {
  const { id } = await requireAuthenticatedUser();
  const password = passwordSchema.safeParse(input?.next);
  if (!password.success) return { error: password.error.issues[0].message };
  if (typeof input.current !== 'string' || !input.current) return { error: 'Enter your current password.' };

  const user = await prisma.user.findUnique({ where: { id }, select: { passwordHash: true } });
  if (!user || !(await bcrypt.compare(input.current, user.passwordHash))) {
    log.warn('password change rejected', { reason: 'current password incorrect' });
    return { error: 'Current password is incorrect.' };
  }

  const hash = await hashPassword(password.data);
  const changed = await prisma.user.updateMany({
    where: { id, passwordHash: user.passwordHash },
    data: passwordUpdate(hash),
  });
  if (!changed.count) return { error: 'Your password changed while this form was open. Sign in and try again.' };

  log.info('password changed');
  return { success: true };
}

export async function forceFxSync(): Promise<{ synced: number }> {
  await requireAuthenticatedUser();
  const timer = log.start('fx sync', { source: 'manual' });
  const synced = await syncAllAutoRates();
  timer.ok({ synced });
  revalidateFinanceTags(CACHE_TAGS.fx);
  revalidatePath('/settings', 'layout');
  return { synced };
}

export async function clearAllData(): Promise<void> {
  await requireAuthenticatedUser();
  // Irreversible and operator-initiated, so it is logged with the row counts it
  // destroyed — the only record that the data was wiped on purpose.
  const timer = log.start('clear all data');
  // All or nothing, so a failure never leaves half a ledger.
  const [insights, transactions, rules, categories, notifications] = await prisma.$transaction([
    prisma.aiInsight.deleteMany(),
    prisma.transaction.deleteMany(),
    prisma.recurringRule.deleteMany(),
    prisma.category.deleteMany(),
    prisma.notification.deleteMany(),
  ]);
  timer.ok({
    insights: insights.count,
    transactions: transactions.count,
    rules: rules.count,
    categories: categories.count,
    notifications: notifications.count,
  });
  revalidateFinanceTags(CACHE_TAGS.transactions, CACHE_TAGS.recurring, CACHE_TAGS.categories);
  revalidatePath('/', 'layout');
}

export async function getDatabaseSize(): Promise<string> {
  await requireAuthenticatedUser();
  try {
    const result = await prisma.$queryRaw<Array<{ pg_size_pretty: string }>>`
      SELECT pg_size_pretty(pg_database_size(current_database()))
    `;
    return result[0]?.pg_size_pretty ?? '—';
  } catch (err) {
    log.warn('database size unavailable', { err });
    return '—';
  }
}
