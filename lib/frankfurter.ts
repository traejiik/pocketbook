import { prisma } from './prisma';
import { logger } from './logger';

const log = logger('fx');

/** The service answered, but not with a rate. 404 means it has none for that day. */
export class FrankfurterError extends Error {
  constructor(readonly status: number) {
    super(`Frankfurter: ${status}`);
  }
}

/**
 * One rate: the latest, or the one for `date` (`YYYY-MM-DD`, weekends and
 * holidays included). Pass `timeoutMs` when somebody is waiting for the answer.
 */
export async function fetchFrankfurterRate(
  from: string,
  to: string,
  { date, timeoutMs }: { date?: string; timeoutMs?: number } = {},
): Promise<number> {
  const url = `https://api.frankfurter.dev/v2/rate/${from}/${to}${date ? `?date=${date}` : ''}`;
  const res = await fetch(url, timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : undefined);
  if (!res.ok) throw new FrankfurterError(res.status);
  const json = await res.json() as { rate: number };
  if (json.rate === undefined) throw new Error(`No rate for ${from}→${to}`);
  return json.rate;
}

export async function syncAllAutoRates(): Promise<number> {
  const rates = await prisma.exchangeRate.findMany({ where: { mode: 'AUTO' } });
  let synced = 0;

  for (const r of rates) {
    const pair = `${r.fromCurrency}/${r.toCurrency}`;
    try {
      const rate = await fetchFrankfurterRate(r.fromCurrency, r.toCurrency);
      await prisma.exchangeRate.update({
        where: { id: r.id },
        data: { rate, updatedAt: new Date(), provider: 'frankfurter.dev' },
      });
      log.debug('rate updated', { pair, rate, previous: Number(r.rate) });
      synced++;
    } catch (err) {
      // One failing pair must not abandon the rest, so this is a warning rather
      // than a throw — but a pair that keeps failing is why a total looks stale.
      log.warn('rate update failed', { pair, err });
    }
  }

  return synced;
}
