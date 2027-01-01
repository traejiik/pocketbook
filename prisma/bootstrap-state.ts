// Shared by `prisma/seed.ts` (which writes the bootstrap state) and
// `prisma/bootstrap-check.ts` (which decides, at container start, whether the
// migrate / seed / FX-backfill steps need to run at all). Keeping the seed's
// invariants next to the check means the two can never disagree about what
// "seeded" means.
import { FxMode, type PrismaClient } from '@prisma/client';

// What a first start tracks, so an amount in any of the sheet's currencies converts
// from the beginning. Never added again later: the owner can stop tracking one.
export const DEFAULT_FX_RATES = [
  { fromCurrency: 'HUF', toCurrency: 'USD', rate: 0.002791, mode: FxMode.AUTO, provider: 'frankfurter.dev' },
  { fromCurrency: 'USD', toCurrency: 'HUF', rate: 358.40,   mode: FxMode.AUTO, provider: 'frankfurter.dev' },
  { fromCurrency: 'HUF', toCurrency: 'EUR', rate: 0.002525, mode: FxMode.AUTO, provider: 'frankfurter.dev' },
  { fromCurrency: 'EUR', toCurrency: 'HUF', rate: 396.10,   mode: FxMode.AUTO, provider: 'frankfurter.dev' },
  { fromCurrency: 'HUF', toCurrency: 'GBP', rate: 0.002174, mode: FxMode.AUTO, provider: 'frankfurter.dev' },
  { fromCurrency: 'GBP', toCurrency: 'HUF', rate: 460.00,   mode: FxMode.AUTO, provider: 'frankfurter.dev' },
];

export type AppliedMigration = {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
};

/**
 * Which migration folders `prisma migrate deploy` still has work for.
 * `pending` are folders with no successful row; `failed` are rows that started
 * but neither finished nor were rolled back — deploy must run so it can surface
 * Prisma's own failed-migration error instead of the app booting on a half schema.
 */
export function pendingMigrations(
  folders: string[],
  applied: AppliedMigration[],
): { pending: string[]; failed: string[] } {
  const done = new Set(
    applied.filter((m) => m.finished_at !== null && m.rolled_back_at === null).map((m) => m.migration_name),
  );
  const failed = applied
    .filter((m) => m.finished_at === null && m.rolled_back_at === null)
    .map((m) => m.migration_name);
  const pending = folders.filter((f) => !done.has(f)).sort();
  return { pending, failed };
}

/**
 * Reasons the idempotent seed still has work to do; empty means it would be a
 * no-op. Mirrors `prisma/seed.ts`: settings, with the default FX
 * pairs on a first start, a Savings category, and the optional bootstrap CSV.
 */
export async function seedWork(
  prisma: PrismaClient,
  opts: { csvPresent: boolean },
): Promise<string[]> {
  const reasons: string[] = [];

  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { id: true } });
  if (!settings) {
    reasons.push('app settings missing');
    // Default rates belong to a first start. Later a missing one was removed on purpose.
    const pairs = await prisma.exchangeRate.findMany({ select: { fromCurrency: true, toCurrency: true } });
    const have = new Set(pairs.map((p) => `${p.fromCurrency}>${p.toCurrency}`));
    const missing = DEFAULT_FX_RATES.filter((fx) => !have.has(`${fx.fromCurrency}>${fx.toCurrency}`));
    if (missing.length > 0) reasons.push(`${missing.length} default FX pair(s) missing`);
  }

  const savings = await prisma.category.findFirst({ where: { kind: 'SAVINGS' }, select: { id: true } });
  if (!savings) reasons.push('savings category missing');

  if (opts.csvPresent) reasons.push('bootstrap CSV present');

  return reasons;
}
