// Server-side loader for the category resolver: every rule plus a year of
// filing history, read once per request so batch callers (CSV import, and later
// plans 06/07) pay for two queries, not one per row.

import type { PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { civilTodayUtc } from '@/lib/format'
import { normaliseMerchant } from '@/lib/merchant'
import { isTxType, kindForType } from '@/lib/transactions/type'
import { historyKey, type HistoryIndex, type ResolverContext } from './resolve'

/** How far back history counts. Long enough to see a monthly habit, short enough to follow a change. */
export const HISTORY_MONTHS = 12

type Client = Pick<PrismaClient, 'categoryRule' | 'category' | 'transaction'>

export async function loadResolverContext(client: Client = prisma, now: Date = new Date()): Promise<ResolverContext> {
  const today = civilTodayUtc(now)
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - HISTORY_MONTHS, today.getUTCDate()))

  const [rules, categories, grouped] = await Promise.all([
    client.categoryRule.findMany({
      select: { id: true, pattern: true, match: true, categoryId: true, createdAt: true, category: { select: { kind: true } } },
    }),
    client.category.findMany({ select: { id: true, kind: true } }),
    client.transaction.groupBy({
      by: ['description', 'type', 'categoryId'],
      // A row still waiting for review was filed on a guess (plan 07), so it is
      // not evidence: two unreviewed payments must not teach "Uncategorised".
      where: { date: { gte: since }, needsReview: false },
      _count: { _all: true },
    }),
  ])

  // A category can change kind after its transactions were filed; history only
  // suggests categories that a transaction of that type could still use.
  const kindOf = new Map(categories.map((c) => [c.id, c.kind]))
  const history: HistoryIndex = {}
  for (const row of grouped) {
    if (!isTxType(row.type) || kindOf.get(row.categoryId) !== kindForType(row.type)) continue
    const merchant = normaliseMerchant(row.description)
    if (!merchant) continue
    const key = historyKey(row.type, merchant)
    const counts = (history[key] ??= {})
    counts[row.categoryId] = (counts[row.categoryId] ?? 0) + row._count._all
  }

  return {
    rules: rules.map((r) => ({
      id: r.id,
      pattern: r.pattern,
      match: r.match,
      categoryId: r.categoryId,
      kind: r.category.kind,
      createdAt: r.createdAt.toISOString(),
    })),
    history,
  }
}
