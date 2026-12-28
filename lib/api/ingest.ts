// Turning an iOS Shortcuts request into a transaction (plan 07). The pure parts
// (`planIngest`, `matchRecurring`) decide the category, the review flag and
// whether the payment is a recurring charge; the route loads their inputs and
// hands the result to the shared create core (`lib/transactions/create.ts`).

import * as z from 'zod'
import type { PrismaClient } from '@prisma/client'
import { normaliseMerchant } from '@/lib/merchant'
import { resolveCategory, ruleMatches, type ResolverContext } from '@/lib/categorise/resolve'
import { formatDateOnly, parseDateOnly } from '@/lib/recurring/dates'
import { kindForType, type CategoryKindName } from '@/lib/transactions/type'
import type { CreateTxInput } from '@/lib/transactions/create'
import type { Currency } from '@/lib/fx'

/** The Shortcuts payload. Field names follow the Wallet trigger's inputs. */
export const ingestSchema = z.object({
  clientId: z.string().trim().min(1, 'Missing clientId').max(120, 'clientId is too long'),
  amount: z.union([z.string().max(60), z.number()], { error: 'Missing amount' }),
  currency: z.string().trim().max(3).optional(),
  merchant: z.string().optional(),
  description: z.string().optional(),
  type: z.enum(['EXPENSE', 'INCOME'], { error: 'Type must be EXPENSE or INCOME' }).default('EXPENSE'),
  categoryId: z.string().min(1).nullish(),
  categoryName: z.string().trim().min(1).nullish(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').refine(isCalendarDay, 'Date must be YYYY-MM-DD').optional(),
  card: z.string().max(60).optional(),
  source: z.enum(['wallet', 'shortcut']).default('shortcut'),
})

export type IngestBody = z.output<typeof ingestSchema>

export type IngestCategory = { id: string; name: string; kind: CategoryKindName }

export type CategorySource = 'id' | 'name' | 'rule' | 'history' | 'fallback' | 'recurring'

/** The name of the category unfiled payments land in, one per kind. */
export const FALLBACK_CATEGORY_NAME = 'Uncategorised'
/** The palette's grey (`CATEGORY_PALETTE` in lib/colors.ts). */
export const FALLBACK_CATEGORY_COLOR = '#8E97A8'

export type IngestPlan = {
  /** `categoryId` is null when nothing filed it: the route uses the fallback category. */
  input: Omit<CreateTxInput, 'categoryId'> & { categoryId: string | null }
  merchant: string
  needsReview: boolean
  categorySource: CategorySource
}

function isCalendarDay(value: string): boolean {
  return formatDateOnly(parseDateOnly(value)) === value
}

/**
 * Decide description, date and category. A category named by id or name, or
 * chosen by an auto-file rule, is trusted. A history match is applied but marked
 * for review, because no one is present on the Wallet path to confirm it (a
 * deliberate difference from the sheet and the import, where history only
 * suggests). With nothing to go on the row goes to the fallback, for review.
 */
export function planIngest(
  body: IngestBody,
  money: { amount: number; currency: Currency },
  ctx: { resolver: ResolverContext; categories: IngestCategory[]; today: Date },
): IngestPlan | { error: string } {
  const description = (body.merchant ?? body.description ?? '').trim().slice(0, 200)
  if (!description) return { error: 'Missing merchant' }
  const kind = kindForType(body.type)
  const base = {
    date: body.date ?? formatDateOnly(ctx.today),
    description,
    amount: money.amount,
    currency: money.currency,
    type: body.type,
  }
  const merchant = normaliseMerchant(description)
  const plan = (categoryId: string | null, categorySource: CategorySource, needsReview: boolean, categoryRuleId?: string): IngestPlan => ({
    input: { ...base, categoryId, ...(categoryRuleId ? { categoryRuleId } : {}) },
    merchant,
    needsReview,
    categorySource,
  })

  if (body.categoryId) {
    const category = ctx.categories.find((c) => c.id === body.categoryId && c.kind === kind)
    return category ? plan(category.id, 'id', false) : { error: 'Category not found' }
  }
  if (body.categoryName) {
    const wanted = body.categoryName.toLocaleLowerCase()
    const category = ctx.categories.find((c) => c.kind === kind && c.name.toLocaleLowerCase() === wanted)
    return category ? plan(category.id, 'name', false) : { error: 'Category not found' }
  }

  const suggestion = resolveCategory(description, body.type, ctx.resolver)
  if (suggestion?.source === 'rule') return plan(suggestion.categoryId, 'rule', false, suggestion.ruleId)
  if (suggestion?.source === 'history') return plan(suggestion.categoryId, 'history', true)
  return plan(null, 'fallback', true)
}

/** An active recurring rule the payment might be, with its recent claimed dates. */
export type RecurringCandidate = {
  id: string
  name: string
  amount: number
  currency: string
  categoryId: string
  /** `YYYY-MM-DD` */
  nextDue: string
  /** Rows already logged for the rule: `date` and, for early payments, `coversDueDate`. */
  rows: { id: string; date: string; coversDueDate: string | null }[]
}

export type RecurringMatch =
  | { settle: { ruleId: string; categoryId: string; expectedDueDate: string } }
  | { duplicateOf: string }

/** How far apart a payment and its charge may be, in days and as a share of the amount. */
export const RECURRING_MATCH_DAYS = 3
export const RECURRING_MATCH_SHARE = 0.03

/**
 * A Wallet payment for something that is already a recurring rule would count
 * twice next to the generated row. If the rule already logged a charge in the
 * three days up to the payment, the payment is that charge. Otherwise, if the
 * rule falls due within three days after the payment, the payment settles that
 * occurrence early, so the sync never logs it (rule 14). Same currency only;
 * the nearest due date wins.
 */
export function matchRecurring(
  payment: { merchant: string; amount: number; currency: string; date: string },
  candidates: RecurringCandidate[],
): RecurringMatch | null {
  if (!payment.merchant) return null
  const day = parseDateOnly(payment.date).getTime()
  const windowMs = RECURRING_MATCH_DAYS * 86_400_000
  const matching = candidates.filter((rule) => {
    const name = normaliseMerchant(rule.name)
    const sameMerchant = ruleMatches(payment.merchant, name, 'CONTAINS') || ruleMatches(name, payment.merchant, 'CONTAINS')
    const expected = Math.abs(rule.amount)
    return sameMerchant
      && rule.currency === payment.currency
      && Math.abs(payment.amount - expected) <= expected * RECURRING_MATCH_SHARE
  })

  for (const rule of matching) {
    const logged = rule.rows.find((row) => {
      const claimed = [row.date, row.coversDueDate].filter((d): d is string => d !== null)
      return claimed.some((d) => {
        const at = parseDateOnly(d).getTime()
        return at <= day && day - at <= windowMs
      })
    })
    if (logged) return { duplicateOf: logged.id }
  }

  const due = matching
    .map((rule) => ({ rule, gap: parseDateOnly(rule.nextDue).getTime() - day }))
    .filter(({ gap }) => gap >= 0 && gap <= windowMs)
    .sort((a, b) => a.gap - b.gap)[0]
  if (!due) return null
  return { settle: { ruleId: due.rule.id, categoryId: due.rule.categoryId, expectedDueDate: due.rule.nextDue } }
}

type Client = Pick<PrismaClient, 'recurringRule' | 'category'>

/** Active rules of the payment's kind, with the rows they logged around the payment date. */
export async function loadRecurringCandidates(client: Client, kind: CategoryKindName, date: string): Promise<RecurringCandidate[]> {
  const day = parseDateOnly(date)
  const from = new Date(day.getTime() - RECURRING_MATCH_DAYS * 86_400_000)
  const rules = await client.recurringRule.findMany({
    where: { archived: false, kind },
    select: {
      id: true, name: true, amount: true, currency: true, categoryId: true, nextDue: true,
      transactions: {
        where: { OR: [{ date: { gte: from, lte: day } }, { coversDueDate: { gte: from, lte: day } }] },
        select: { id: true, date: true, coversDueDate: true },
      },
    },
  })
  return rules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    amount: Number(rule.amount),
    currency: rule.currency,
    categoryId: rule.categoryId,
    nextDue: formatDateOnly(rule.nextDue),
    rows: rule.transactions.map((row) => ({
      id: row.id,
      date: formatDateOnly(row.date),
      coversDueDate: row.coversDueDate ? formatDateOnly(row.coversDueDate) : null,
    })),
  }))
}

/**
 * The category unfiled payments land in, created the first time it is needed.
 * It is an ordinary category: if the owner deletes it, the next unfiled payment
 * creates it again.
 */
export async function ensureFallbackCategory(client: Client, kind: CategoryKindName): Promise<{ id: string; name: string }> {
  return client.category.upsert({
    where: { name_kind: { name: FALLBACK_CATEGORY_NAME, kind } },
    create: { name: FALLBACK_CATEGORY_NAME, kind, color: FALLBACK_CATEGORY_COLOR },
    update: {},
    select: { id: true, name: true },
  })
}
