import type { Prisma } from '@prisma/client'
import type { Currency } from '@/lib/fx'
import { prisma } from '@/lib/prisma'
import { FRESH_LIMIT, OLDER_LIMIT, READ_LIMIT, type BellData, type Notice } from './types'

/** A question reads its category live, so a renamed one shows its new name. */
export const withAskCategory = { askCategory: { select: { name: true, color: true } } } satisfies Prisma.NotificationInclude

type Row = Prisma.NotificationGetPayload<{ include: typeof withAskCategory }>

const newestFirst = [{ createdAt: 'desc' }, { id: 'desc' }] satisfies Prisma.NotificationOrderByWithRelationInput[]

export function toNotice(row: Row): Notice {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    place: row.place,
    amount: row.amount !== null && row.currency && row.type
      ? { value: Number(row.amount), currency: row.currency as Currency, type: row.type }
      : null,
    category: row.askCategory
      ? { id: row.askCategoryId, ...row.askCategory }
      : row.categoryName !== null && row.categoryColor !== null
        ? { id: null, name: row.categoryName, color: row.categoryColor }
        : null,
    read: row.read,
    at: row.createdAt.toISOString(),
  }
}

export async function getBell(): Promise<BellData> {
  const load = (read: boolean, take: number) =>
    prisma.notification.findMany({ where: { read }, orderBy: newestFirst, take, include: withAskCategory })
  const [fresh, read, readCount] = await Promise.all([
    load(false, FRESH_LIMIT),
    load(true, READ_LIMIT),
    prisma.notification.count({ where: { read: true } }),
  ])
  return { fresh: fresh.map(toNotice), read: read.map(toNotice), readCount }
}

/** The read ones after the last one shown. The id settles two with the same time. */
export async function getOlder(before: { at: Date; id: string }): Promise<Notice[]> {
  const rows = await prisma.notification.findMany({
    where: { read: true, OR: [{ createdAt: { lt: before.at } }, { createdAt: before.at, id: { lt: before.id } }] },
    orderBy: newestFirst,
    take: OLDER_LIMIT,
    include: withAskCategory,
  })
  return rows.map(toNotice)
}
