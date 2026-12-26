// POST /api/v1/transactions: log one transaction from iOS Shortcuts (plan 07).
// A documented exception to rule 3: Shortcuts cannot hold a session or call a
// Server Action, so this route authenticates a bearer token and then goes
// through the same create core as the transaction sheet. Error text stays
// short, because Shortcuts may read it aloud. Every answer, refusals included,
// carries `message`: one line the shortcut shows as is, so it needs no If.

import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { civilTodayUtc, fmtCur } from '@/lib/format'
import { convertForeign, type Currency } from '@/lib/fx'
import { fmtOriginal, type OriginalMoney } from '@/lib/foreign-currencies'
import { parseMoney } from '@/lib/money-parse'
import { formatDateOnly } from '@/lib/recurring/dates'
import { requireApiToken } from '@/lib/api/token'
import {
  ensureFallbackCategory,
  ingestSchema,
  loadRecurringCandidates,
  matchRecurring,
  planIngest,
  type CategorySource,
} from '@/lib/api/ingest'
import { loadResolverContext } from '@/lib/categorise/context'
import { createTransaction } from '@/lib/transactions/create'
import { kindForType } from '@/lib/transactions/type'
import { sendInstanceNotification } from '@/lib/notifications/instance'

export const dynamic = 'force-dynamic'

const log = logger('api')

function fail(status: number, error: string): Response {
  return Response.json({ error, message: `Not logged: ${error.replace(/\.$/, '')}. Add it by hand.` }, { status })
}

function duplicate(id: string, recurring = false): Response {
  const message = recurring ? 'Already logged as a recurring charge.' : 'Already logged.'
  return Response.json({ id, duplicate: true, ...(recurring ? { matched: 'recurring' } : {}), message }, { status: 200 })
}

export async function POST(req: Request) {
  const auth = await requireApiToken(req, 'transactions:create')
  if (auth instanceof Response) {
    const { error } = (await auth.json()) as { error: string }
    return fail(auth.status, error)
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return fail(400, 'Send JSON')
  }
  const parsed = ingestSchema.safeParse(raw)
  if (!parsed.success) return fail(422, parsed.error.issues[0].message)
  const body = parsed.data
  const source = body.source === 'wallet' ? 'WALLET' : 'SHORTCUT'
  const fields = { tokenId: auth.tokenId, source, clientId: body.clientId, card: body.card }

  // A retried run answers with its first row before any other work.
  const seen = await prisma.transaction.findUnique({ where: { clientId: body.clientId }, select: { id: true } })
  if (seen) {
    log.info('api transaction duplicate', { ...fields, id: seen.id })
    return duplicate(seen.id)
  }

  // The amount could not be booked. `alert` tells the owner on Discord too.
  const refuseMoney = (reason: string, alert: boolean): Response => {
    log.warn('api transaction refused', { ...fields, merchant: body.merchant, amount: String(body.amount), reason })
    if (alert) {
      // A payment abroad must not vanish silently: tell the owner to log it by hand.
      void sendInstanceNotification({
        type: 'systemAlerts',
        title: 'Payment not logged',
        description: `${body.merchant ?? body.description ?? 'A payment'} · ${String(body.amount)}: ${reason[0].toLowerCase()}${reason.slice(1)}. Add it by hand.`,
      }).catch((error: unknown) => log.warn('api alert failed', { error }))
    }
    return fail(422, reason)
  }

  const today = civilTodayUtc()
  const parsedMoney = parseMoney(body.amount, body.currency)
  if ('error' in parsedMoney) return refuseMoney(parsedMoney.error, parsedMoney.error.startsWith('Unsupported currency'))

  // A currency Pocketbook does not track is booked in the anchor, at the rate of
  // the payment's own day, with what was paid kept beside it.
  let money: { amount: number; currency: Currency }
  let original: OriginalMoney | undefined
  if (parsedMoney.foreign) {
    const converted = await convertForeign(parsedMoney.amount, parsedMoney.foreign, body.date ?? formatDateOnly(today))
    if (!converted) return refuseMoney(`No exchange rate for ${parsedMoney.foreign}`, true)
    original = { amount: parsedMoney.amount, currency: parsedMoney.foreign }
    money = { amount: converted.amount, currency: converted.currency }
    log.info('api payment converted', { ...fields, from: fmtOriginal(original), rate: converted.rate, amount: money.amount, currency: money.currency })
  } else {
    money = { amount: parsedMoney.amount, currency: parsedMoney.currency! }
  }

  const [resolver, categories] = await Promise.all([
    loadResolverContext(),
    prisma.category.findMany({ select: { id: true, name: true, kind: true } }),
  ])
  const plan = planIngest(body, money, { resolver, categories, today })
  if ('error' in plan) {
    log.warn('api transaction refused', { ...fields, reason: plan.error })
    return fail(422, plan.error)
  }

  const kind = kindForType(plan.input.type)
  const candidates = await loadRecurringCandidates(prisma, kind, plan.input.date)
  const recurring = matchRecurring({ merchant: plan.merchant, amount: money.amount, currency: money.currency, date: plan.input.date }, candidates)
  if (recurring && 'duplicateOf' in recurring) {
    log.info('api transaction duplicate', { ...fields, id: recurring.duplicateOf, matched: 'recurring' })
    return duplicate(recurring.duplicateOf, true)
  }

  let categoryId = plan.input.categoryId
  let categorySource: CategorySource = plan.categorySource
  let needsReview = plan.needsReview
  let input = { ...plan.input }
  if (recurring) {
    // The payment is the rule's next charge: file it like the rule, settled early.
    categoryId = recurring.settle.categoryId
    categorySource = 'recurring'
    needsReview = false
    input = { ...input, recurringRuleId: recurring.settle.ruleId, logEarly: true, expectedDueDate: recurring.settle.expectedDueDate, categoryRuleId: undefined }
  }
  const category = categoryId
    ? categories.find((c) => c.id === categoryId)!
    : await ensureFallbackCategory(prisma, kind)

  // The reference rate is not the bank's, so a converted amount is an estimate
  // until the owner has seen it, however sure the category is.
  const checks = [original && 'amount', needsReview && 'category'].filter(Boolean).join(' and ')
  if (original) needsReview = true

  const result = await createTransaction({ ...input, categoryId: category.id, original }, { source, clientId: body.clientId, needsReview })
  if ('error' in result) {
    log.warn('api transaction refused', { ...fields, reason: result.error })
    return fail(422, result.error)
  }
  if (result.duplicate) return duplicate(result.id)

  log.info('api transaction', { ...fields, id: result.id, merchant: plan.merchant, categorySource, needsReview })
  return Response.json({
    id: result.id,
    description: input.description,
    amount: money.amount,
    currency: money.currency,
    ...(original ? { original } : {}),
    category: { id: category.id, name: category.name },
    needsReview,
    message: `Logged ${input.description}, ${fmtCur(money.amount, money.currency)}${original ? ` (from ${fmtOriginal(original)})` : ''}, under ${category.name}.`
      + (checks ? ` Check the ${checks} in Pocketbook.` : ''),
  }, { status: 201 })
}
