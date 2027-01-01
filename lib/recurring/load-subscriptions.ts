import { prisma } from '@/lib/prisma'
import { resolveSubscriptions } from './subscriptions'

/** The expense categories, and which of them holds subscriptions. */
export async function loadSubscriptions() {
  const [settings, rows] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { subscriptionsCategoryId: true } }),
    prisma.category.findMany({
      where: { kind: 'EXPENSE' },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, kind: true, _count: { select: { recurringRules: { where: { archived: false } } } } },
    }),
  ])
  const counts = new Map(rows.map((c) => [c.id, c._count.recurringRules]))
  const categories = rows.map(({ id, name, kind }) => ({ id, name, kind }))
  return { categories, chosen: resolveSubscriptions(settings?.subscriptionsCategoryId ?? null, categories, counts) }
}
