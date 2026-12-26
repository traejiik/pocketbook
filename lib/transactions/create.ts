// Creating one transaction: the single path behind the transaction sheet's
// Server Action and the `/api/v1` ingest route (plan 07), so both lock the FX
// rate (rule 9), sign by type (rule 16), settle early payments and reconcile
// installments (rules 14–15), invalidate caches (rule 5) and log (rule 20) the
// same way. Callers authenticate and validate their own input first.

import { Prisma, type TransactionSource } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { lockRate, type Currency } from '@/lib/fx'
import type { OriginalMoney } from '@/lib/foreign-currencies'
import { logger } from '@/lib/logger'
import { reconcileInstallmentRule } from '@/lib/recurring/installments'
import { settleNextOccurrence } from '@/lib/recurring/early'
import { formatDateOnly } from '@/lib/recurring/dates'
import { lockRecurringRules } from '@/lib/recurring/locking'
import { checkCategoryAndPot } from './guards'
import { revalidateTransactionWrites } from './revalidate'
import { signedForType, type TxType } from './type'

const log = logger('transactions')

export type CreateTxInput = {
  /** Calendar day, `YYYY-MM-DD`; stored as UTC midnight (rule 13). */
  date: string
  description: string
  note?: string | null
  /** Magnitude; the sign comes from `type`. */
  amount: number
  currency: Currency
  /** What was paid, when `amount` is a conversion of it. */
  original?: OriginalMoney
  type: TxType
  categoryId: string
  recurringRuleId?: string | null
  /** Settle `recurringRuleId`'s next occurrence ahead of its due date. */
  logEarly?: boolean
  expectedDueDate?: string
  /** The auto-file rule that chose the category, counted only if it still matches. */
  categoryRuleId?: string
}

export type CreateTxMeta = {
  source: TransactionSource
  /** Idempotency key: a repeat returns the existing row instead of a second one. */
  clientId?: string
  needsReview?: boolean
}

export type CreateTxResult =
  | { ok: true; id: string; duplicate?: false }
  | { ok: true; id: string; duplicate: true }
  | { error: string }

export async function createTransaction(input: CreateTxInput, meta: CreateTxMeta): Promise<CreateTxResult> {
  const { clientId } = meta
  if (clientId) {
    const seen = await prisma.transaction.findUnique({ where: { clientId }, select: { id: true } })
    if (seen) {
      log.info('transaction duplicate', { id: seen.id, clientId, source: meta.source })
      return { ok: true, id: seen.id, duplicate: true }
    }
  }

  const logEarly = input.logEarly ?? false
  const signedAmount = signedForType(input.amount, input.type)
  const date = new Date(input.date)
  const requestedRule = input.recurringRuleId ?? null

  // Freeze the FX rate at write time so the transaction's anchor value stays put
  // even as live rates move. `lock.fxAnchor` is the current anchor currency.
  const lock = await lockRate(input.currency)

  const guard = await checkCategoryAndPot(input, undefined, lock.fxRate, logEarly)
  if (guard) {
    log.warn('transaction rejected', { type: input.type, categoryId: input.categoryId, source: meta.source, reason: guard.error })
    return guard
  }

  let coversDueDate: Date | null = null
  let ruleHit = false

  let outcome: CreateTxResult
  try {
    outcome = await prisma.$transaction(async (tx): Promise<CreateTxResult> => {
      let expected = input.expectedDueDate
      if (logEarly && requestedRule && expected === undefined) {
        const preview = await tx.recurringRule.findUnique({ where: { id: requestedRule }, select: { nextDue: true } })
        if (preview) expected = formatDateOnly(preview.nextDue)
      }

      const locked = await lockRecurringRules(tx, [requestedRule])

      if (logEarly && requestedRule) {
        if (!locked.has(requestedRule)) return { error: 'That recurring rule is no longer active.' }
        const settled = await settleNextOccurrence(tx, requestedRule, input.type, expected, date)
        if ('error' in settled) return settled
        coversDueDate = settled.coversDueDate
      } else if (requestedRule) {
        if (!locked.has(requestedRule)) return { error: 'That recurring rule no longer exists.' }
        const taken = await tx.transaction.findFirst({
          where: { recurringRuleId: requestedRule, OR: [{ date }, { coversDueDate: date }] },
          select: { id: true },
        })
        if (taken) return { error: `The ${input.date} payment for this recurring rule is already logged.` }
      }

      const created = await tx.transaction.create({
        data: {
          date,
          description: input.description,
          note: input.note ?? null,
          amount: signedAmount,
          currency: input.currency,
          originalAmount: input.original?.amount ?? null,
          originalCurrency: input.original?.currency ?? null,
          type: input.type,
          categoryId: input.categoryId,
          recurringRuleId: requestedRule,
          coversDueDate,
          fxRate: lock.fxRate,
          fxAnchor: lock.fxAnchor,
          clientId: clientId ?? null,
          source: meta.source,
          needsReview: meta.needsReview ?? false,
        },
      })
      if (requestedRule) await reconcileInstallmentRule(tx, requestedRule)
      // Count the auto-file rule only when the entry was saved under its category;
      // a rule that was overridden, or removed meanwhile, matches no row.
      if (input.categoryRuleId) {
        const { count } = await tx.categoryRule.updateMany({
          where: { id: input.categoryRuleId, categoryId: input.categoryId },
          data: { hitCount: { increment: 1 }, lastMatchedAt: new Date() },
        })
        ruleHit = count > 0
      }
      return { ok: true, id: created.id }
    })
  } catch (error) {
    // Two requests with one key can both pass the read above; the unique index
    // lets exactly one insert win, and the other answers with the winner's row.
    if (clientId && isClientIdConflict(error)) {
      const winner = await prisma.transaction.findUnique({ where: { clientId }, select: { id: true } })
      if (winner) {
        log.info('transaction duplicate', { id: winner.id, clientId, source: meta.source })
        return { ok: true, id: winner.id, duplicate: true }
      }
    }
    throw error
  }

  if ('error' in outcome) {
    log.warn('transaction rejected', { ruleId: requestedRule ?? undefined, source: meta.source, reason: outcome.error })
    return outcome
  }

  log.info('transaction created', {
    id: outcome.id,
    description: input.description,
    amount: signedAmount,
    currency: input.currency,
    originalAmount: input.original?.amount,
    originalCurrency: input.original?.currency,
    type: input.type,
    date: input.date,
    categoryId: input.categoryId,
    ruleId: requestedRule ?? undefined,
    settles: coversDueDate ? formatDateOnly(coversDueDate) : undefined,
    autoFiledBy: ruleHit ? input.categoryRuleId : undefined,
    source: meta.source,
    clientId,
    needsReview: meta.needsReview || undefined,
    fxRate: lock.fxRate,
    fxAnchor: lock.fxAnchor,
  })

  revalidateTransactionWrites()
  return outcome
}

// The driver adapter reports a unique violation's fields in different shapes, so
// any P2002 counts; the caller only treats it as a duplicate when a row with the
// key actually exists, and rethrows otherwise.
function isClientIdConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
