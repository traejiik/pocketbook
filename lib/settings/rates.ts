import { prisma } from '@/lib/prisma'
import type { RateRow } from '@/lib/fx-path'

/** The main currency and every stored rate, as plain values. */
export async function loadRates(): Promise<{ anchor: string; rows: RateRow[]; fxAutoSync: boolean }> {
  const [settings, rates] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 'singleton' } }),
    prisma.exchangeRate.findMany(),
  ])
  return {
    anchor: settings?.anchorCurrency ?? 'HUF',
    fxAutoSync: settings?.fxAutoSync ?? true,
    rows: rates.map((r) => ({
      from: r.fromCurrency, to: r.toCurrency, rate: Number(r.rate), mode: r.mode, updatedAt: r.updatedAt.toISOString(),
    })),
  }
}
