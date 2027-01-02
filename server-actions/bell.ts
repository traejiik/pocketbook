'use server'

import * as z from 'zod'
import { getOlder, toNotice, withAskCategory } from '@/lib/bell/read'
import { DETAIL_MAX, FRESH_LIMIT, NOTICE_KINDS, TITLE_MAX, type NewNotice, type Notice } from '@/lib/bell/types'
import { logger } from '@/lib/logger'
import { prisma } from '@/lib/prisma'
import { requireAuthenticatedUser } from '@/lib/require-auth'
import { TX_TYPES } from '@/lib/transactions/type'
import { createRuleFromDescription } from '@/server-actions/category-rules'

// Nothing here revalidates a page or a cache tag: the browser already shows the change,
// and saving a message must not reload the page under the owner.

const log = logger('bell')

const idSchema = z.string().min(1).max(64)

/** Long text is cut, not refused: half a message is better than none. */
const textUpTo = (max: number) => z.string().trim().min(1)
  .transform((text) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text))

const noticeSchema = z.strictObject({
  id: idSchema,
  kind: z.enum(NOTICE_KINDS),
  title: textUpTo(TITLE_MAX),
  detail: textUpTo(DETAIL_MAX).nullable(),
  place: textUpTo(TITLE_MAX).nullable(),
  amount: z.strictObject({
    value: z.number().nonnegative().max(999_999_999_999),
    currency: z.enum(['HUF', 'USD', 'EUR', 'GBP']),
    type: z.enum(TX_TYPES),
  }).nullable(),
  category: z.strictObject({
    id: idSchema.nullable(),
    name: z.string().min(1).max(200),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
  }).nullable(),
}).refine((notice) => notice.kind !== 'QUESTION' || !!notice.category?.id)

export async function saveNotice(input: NewNotice): Promise<{ ok: true } | { error: string }> {
  await requireAuthenticatedUser()
  const parsed = noticeSchema.safeParse(input)
  if (!parsed.success) {
    log.warn('notification refused', { reason: parsed.error.issues[0]?.path.join('.') || 'shape' })
    return { error: 'That notification could not be saved.' }
  }
  const { id, kind, title, detail, place, amount, category } = parsed.data
  const asks = kind === 'QUESTION'
  const create = prisma.notification.createMany({
    data: [{
      id, kind, title, detail, place,
      amount: amount?.value ?? null,
      currency: amount?.currency ?? null,
      type: amount?.type ?? null,
      categoryName: asks ? null : category?.name ?? null,
      categoryColor: asks ? null : category?.color ?? null,
      askCategoryId: asks ? category!.id : null,
    }],
    skipDuplicates: true,
  })
  try {
    // Two open questions about one merchant would contradict each other.
    if (asks) await prisma.$transaction([prisma.notification.deleteMany({ where: { kind, title, id: { not: id } } }), create])
    else await create
  } catch (err) {
    log.warn('notification not saved', { kind, err })
    return { error: 'That notification could not be saved.' }
  }
  log.debug('notification saved', { id, kind })
  return { ok: true }
}

export async function markNotices(ids: string[], read: boolean): Promise<void> {
  await requireAuthenticatedUser()
  const where = { id: { in: z.array(idSchema).max(FRESH_LIMIT).parse(ids) } }
  await prisma.notification.updateMany({ where, data: { read: z.boolean().parse(read) } })
}

export async function deleteNotice(id: string): Promise<void> {
  await requireAuthenticatedUser()
  await prisma.notification.deleteMany({ where: { id: idSchema.parse(id) } })
}

export async function deleteReadNotices(): Promise<void> {
  await requireAuthenticatedUser()
  const result = await prisma.notification.deleteMany({ where: { read: true } })
  log.info('read notifications deleted', { count: result?.count })
}

export async function olderNotices(before: { at: string; id: string }): Promise<Notice[]> {
  await requireAuthenticatedUser()
  const { at, id } = z.object({ at: z.iso.datetime(), id: idSchema }).parse(before)
  return getOlder({ at: new Date(at), id })
}

/** `notice` is what the question became, or null when its row went. */
export async function answerQuestion(
  id: string,
  remember: boolean,
  from: 'toast' | 'panel',
): Promise<{ notice: Notice | null } | { error: string }> {
  await requireAuthenticatedUser()
  const question = await prisma.notification.findUnique({ where: { id: idSchema.parse(id) }, include: withAskCategory })
  if (question?.kind !== 'QUESTION' || !question.askCategoryId || !question.askCategory) return { error: 'That question is gone.' }

  if (remember) {
    const result = await createRuleFromDescription({ categoryId: question.askCategoryId, description: question.title })
    if ('error' in result) return result
  } else if (from === 'panel') {
    await prisma.notification.deleteMany({ where: { id: question.id } })
    return { notice: null }
  }
  const answered = await prisma.notification.update({
    where: { id: question.id },
    data: {
      kind: 'DONE',
      title: remember ? `“${question.title}” goes to ${question.askCategory.name}` : `“${question.title}” is not remembered`,
      detail: remember ? 'From now on' : 'Auto-file rules',
      askCategoryId: null,
      read: true,
    },
    include: withAskCategory,
  })
  return { notice: toNotice(answered) }
}
