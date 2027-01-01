'use server';

import * as z from 'zod';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { FrankfurterError, fetchFrankfurterRate, syncAllAutoRates } from '@/lib/frankfurter';
import { lockRate } from '@/lib/fx';
import { CACHE_TAGS, revalidateFinanceTags } from '@/lib/cache';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { hashPassword, passwordSchema, passwordUpdate } from '@/lib/owner/password';

const log = logger('settings');

// Somebody is waiting on the Add button.
const ADD_CURRENCY_TIMEOUT_MS = 5_000;

const currencySchema = z.enum(['HUF', 'USD', 'EUR', 'GBP']);
const rateSchema = z.object({
  from: currencySchema,
  to: currencySchema,
  rate: z.number().positive().finite(),
  mode: z.enum(['AUTO', 'MANUAL']),
});

export async function setAnchorCurrency(code: string) {
  await requireAuthenticatedUser();
  currencySchema.parse(code);
  const timer = log.start('anchor currency change', { to: code });
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { anchorCurrency: code },
  });

  // Frozen rates are stored relative to a specific anchor, so switching the anchor
  // re-baselines every transaction to today's rate for the NEW anchor. This is the
  // one moment history re-prices; afterwards rows are frozen again. Recurring is
  // unaffected (it converts live and has no stored lock).
  const currencies = await prisma.transaction.findMany({
    distinct: ['currency'],
    select: { currency: true },
  });
  const locks = await Promise.all(
    currencies.map(async ({ currency }) => ({
      currency,
      ...(await lockRate(currency as 'HUF' | 'USD' | 'EUR' | 'GBP', code)),
    })),
  );
  await prisma.$transaction(
    locks.map((l) =>
      prisma.transaction.updateMany({
        where: { currency: l.currency },
        data: { fxRate: l.fxRate, fxAnchor: l.fxAnchor },
      }),
    ),
  );

  timer.ok({ relockedCurrencies: locks.length });

  // The anchor moved *and* every transaction was re-locked to it, so both the FX
  // and transaction reads are now wrong.
  revalidateFinanceTags(CACHE_TAGS.fx, CACHE_TAGS.transactions);
  revalidatePath('/', 'layout');
}

export async function setExchangeRate(input: {
  from: string;
  to: string;
  rate: number;
  mode: 'AUTO' | 'MANUAL';
}) {
  await requireAuthenticatedUser();
  const { from, to, rate, mode } = rateSchema.parse(input);
  await prisma.exchangeRate.upsert({
    where: { fromCurrency_toCurrency: { fromCurrency: from, toCurrency: to } },
    update: { rate, mode, updatedAt: new Date() },
    create: { fromCurrency: from, toCurrency: to, rate, mode },
  });
  log.info('exchange rate set', { pair: `${from}/${to}`, rate, mode });
  revalidateFinanceTags(CACHE_TAGS.fx);
  revalidatePath('/', 'layout');
}

/**
 * Track a currency at its real rate, kept up to date automatically. Without a rate
 * nothing is added: a stand-in would silently convert every amount wrongly.
 */
export async function addTrackedCurrency(code: string): Promise<{ ok: true } | { error: string }> {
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
    rate = await fetchFrankfurterRate(code, anchor, { timeoutMs: ADD_CURRENCY_TIMEOUT_MS });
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

export async function removeTrackedCurrency(from: string, to: string) {
  await requireAuthenticatedUser();
  const removed = await prisma.exchangeRate.deleteMany({
    where: { fromCurrency: from, toCurrency: to },
  });
  log.info('currency untracked', { pair: `${from}/${to}`, removed: removed.count });
  revalidateFinanceTags(CACHE_TAGS.fx);
  revalidatePath('/settings', 'layout');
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

export async function setAutoInsights(enabled: boolean) {
  await requireAuthenticatedUser();
  await prisma.appSettings.update({
    where: { id: 'singleton' },
    data: { autoInsightsMonthly: enabled },
  });
  log.info('setting changed', { setting: 'autoInsightsMonthly', value: enabled });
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
  const insights = await prisma.aiInsight.deleteMany();
  const transactions = await prisma.transaction.deleteMany();
  const rules = await prisma.recurringRule.deleteMany();
  const categories = await prisma.category.deleteMany();
  timer.ok({
    insights: insights.count,
    transactions: transactions.count,
    rules: rules.count,
    categories: categories.count,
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
