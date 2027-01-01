import { cache } from 'react';
import { prisma } from './prisma';
import { FrankfurterError, fetchFrankfurterRate } from './frankfurter';
import { civilTodayUtc } from './format';
import { logger } from './logger';

const log = logger('fx');

export type Currency = 'HUF' | 'USD' | 'EUR' | 'GBP';

const CURRENCIES: Currency[] = ['HUF', 'USD', 'EUR', 'GBP'];

export function isCurrency(value: string): value is Currency {
  return CURRENCIES.includes(value as Currency);
}

export const getAnchorCurrency = cache(async (): Promise<string> => {
  const settings = await prisma.appSettings.findFirst({ where: { id: 'singleton' } });
  return settings?.anchorCurrency ?? 'HUF';
});

// Load every stored rate once per request and index it by `${from}:${to}`.
// One query instead of one findUnique per transaction row, and it gives us the
// full set so we can triangulate cross rates that aren't stored directly.
const getRateIndex = cache(async (): Promise<Map<string, number>> => {
  const rows = await prisma.exchangeRate.findMany();
  const index = new Map<string, number>();
  for (const row of rows) {
    index.set(`${row.fromCurrency}:${row.toCurrency}`, Number(row.rate));
  }
  return index;
});

// Resolve a rate directly, or triangulate through a single pivot currency
// (e.g. EUR→USD via EUR→HUF→USD when only HUF pairs are stored). Returns null
// only when no path exists — callers must treat null as "unconvertible", never 0.
async function resolveRate(from: string, to: string): Promise<number | null> {
  if (from === to) return 1;
  const index = await getRateIndex();

  const direct = index.get(`${from}:${to}`);
  if (direct !== undefined) return direct;

  for (const pivot of CURRENCIES) {
    if (pivot === from || pivot === to) continue;
    const leg1 = index.get(`${from}:${pivot}`);
    const leg2 = index.get(`${pivot}:${to}`);
    if (leg1 !== undefined && leg2 !== undefined) return leg1 * leg2;
  }

  return null;
}

export async function getRate(from: Currency, to: Currency): Promise<number | null> {
  return resolveRate(from, to);
}

export async function toAnchor(amount: number, from: Currency): Promise<number | null> {
  const anchor = await getAnchorCurrency();
  if (from === anchor) return amount;
  const rate = await resolveRate(from, anchor);
  return rate !== null ? amount * rate : null;
}

/** How much one unit of each currency is worth in the main one, which is always there at 1. Absent means no rate. */
export type AnchorRates = Partial<Record<Currency, number>>;

export async function getAnchorRates(): Promise<AnchorRates> {
  const anchor = await getAnchorCurrency();
  const rates: AnchorRates = {};
  for (const currency of CURRENCIES) {
    const rate = await resolveRate(currency, anchor);
    if (rate !== null) rates[currency] = rate;
  }
  return rates;
}

export type FxLock = { fxRate: number | null; fxAnchor: string };

// Snapshot the current `currency → anchor` rate so a transaction can freeze it at
// write time. `fxRate` is 1 when the transaction is already in the anchor, and
// null when no FX path exists (kept consistent with toAnchor's "unconvertible"
// contract — callers store the null and let reads fall back / surface it).
export async function lockRate(from: Currency, anchor?: string): Promise<FxLock> {
  const target = anchor ?? (await getAnchorCurrency());
  if (from === target) return { fxRate: 1, fxAnchor: target };
  const rate = await resolveRate(from, target);
  return { fxRate: rate, fxAnchor: target };
}

// Read a transaction's anchor value using its frozen rate. The stored rate is used
// only while it still targets the current anchor; otherwise (legacy/null rows, or
// the brief window mid anchor-switch before re-locking) we fall back to a live
// conversion so nothing silently drops to zero. Returns null only when the live
// fallback also has no path — same semantics as toAnchor.
export async function frozenToAnchor(
  amount: number,
  from: Currency,
  fxRate: number | null,
  fxAnchor: string | null,
): Promise<number | null> {
  const anchor = await getAnchorCurrency();
  if (fxRate !== null && fxAnchor === anchor) return amount * fxRate;
  return toAnchor(amount, from);
}

/** How long an ingest request may wait for one rate; a phone is on the other end. */
const FOREIGN_RATE_TIMEOUT_MS = 5000;

/**
 * Convert a payment in a currency Pocketbook does not track to the anchor, at the
 * rate of the day it was made. Whole forints for HUF, cents otherwise. Returns
 * null when there is no usable rate, and the caller must then refuse the payment
 * rather than guess.
 */
export async function convertForeign(
  amount: number,
  from: string,
  date: string,
): Promise<{ amount: number; currency: Currency; rate: number } | null> {
  const anchor = await getAnchorCurrency();
  if (!isCurrency(anchor)) return null;
  try {
    const rate = await foreignRate(from, anchor, date);
    const scale = anchor === 'HUF' ? 1 : 100;
    const converted = Math.round(amount * rate * scale) / scale;
    if (!Number.isFinite(converted) || converted <= 0) return null;
    return { amount: converted, currency: anchor, rate };
  } catch (err) {
    log.warn('foreign rate unavailable', { pair: `${from}/${anchor}`, date, err });
    return null;
  }
}

async function foreignRate(from: string, to: string, date: string): Promise<number> {
  try {
    return await fetchFrankfurterRate(from, to, { date, timeoutMs: FOREIGN_RATE_TIMEOUT_MS });
  } catch (err) {
    // Just after midnight a phone can be a day ahead of the service, which then
    // has no rate for that date. The latest one is the right answer; for a past
    // day without a rate it would not be.
    const reached = date < civilTodayUtc().toISOString().slice(0, 10);
    if (reached || !(err instanceof FrankfurterError) || err.status !== 404) throw err;
    return fetchFrankfurterRate(from, to, { timeoutMs: FOREIGN_RATE_TIMEOUT_MS });
  }
}
