'use server';

import * as z from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { lockRate } from '@/lib/fx';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { reconcileInstallmentRule } from '@/lib/recurring/installments';
import { EARLY_PAYMENT_DATE_ERROR, releaseOccurrence, settleNextOccurrence } from '@/lib/recurring/early';
import { formatDateOnly } from '@/lib/recurring/dates';
import { lockRecurringRules } from '@/lib/recurring/locking';
import { TX_TYPES, signedForType } from '@/lib/transactions/type';
import { createTransaction } from '@/lib/transactions/create';
import { checkCategoryAndPot } from '@/lib/transactions/guards';
import { noteSchema } from '@/lib/transactions/note';
import { revalidateTransactionWrites } from '@/lib/transactions/revalidate';

const log = logger('transactions');

const txSchema = z.object({
  id: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1).max(200),
  /** Blank or null clears it; leaving it out of an edit keeps the stored note. */
  note: noteSchema.nullish(),
  amount: z.number().positive(),
  currency: z.enum(['HUF', 'USD', 'EUR', 'GBP']),
  type: z.enum(TX_TYPES),
  categoryId: z.string().min(1),
  recurringRuleId: z.string().optional().nullable(),
  /**
   * "Log recurring early": this transaction settles `recurringRuleId`'s next
   * occurrence, advancing the rule so the sync does not log it again. On edit,
   * turning it off hands the occurrence back (see `releaseOccurrence`).
   */
  logEarly: z.boolean().optional().default(false),
  expectedDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** The auto-file rule that chose this new entry's category in the sheet, if any. */
  categoryRuleId: z.string().min(1).optional(),
});

export type TxInput = z.input<typeof txSchema>;
export type TxResult = { ok: true; notice?: string } | { error: string };

export async function upsertTransaction(input: TxInput): Promise<TxResult> {
  await requireAuthenticatedUser();

  const parsed = txSchema.parse(input);
  const { id, logEarly, expectedDueDate, categoryRuleId, ...fields } = parsed;

  if (!id) {
    const created = await createTransaction(
      { ...fields, logEarly, expectedDueDate, categoryRuleId },
      { source: 'APP' },
    );
    return 'error' in created ? created : { ok: true };
  }

  // The sign comes from the type (rule 16): income and withdrawals positive,
  // expenses and savings deposits negative.
  const signedAmount = signedForType(fields.amount, fields.type);
  const base = {
    date: new Date(fields.date),
    description: fields.description,
    // Prisma skips an undefined field, so an edit that sent no note keeps it.
    note: fields.note,
    amount: signedAmount,
    currency: fields.currency,
    type: fields.type,
    categoryId: fields.categoryId,
    // Saving an edit is reviewing the row (plan 07).
    needsReview: false,
  };
  const requestedRule = fields.recurringRuleId ?? null;

  // Freeze the FX rate at write time so the transaction's anchor value stays put
  // even as live rates move. `lock.fxAnchor` is the current anchor currency.
  const lock = await lockRate(fields.currency);

  const guard = await checkCategoryAndPot(fields, id, lock.fxRate, logEarly);
  if (guard) {
    log.warn('transaction rejected', { id, type: fields.type, categoryId: fields.categoryId, reason: guard.error });
    return guard;
  }

  let notice: string | undefined;
  let ruleId: string | null = requestedRule;
  let coversDueDate: Date | null = null;

  const outcome = await prisma.$transaction(async (tx): Promise<TxResult> => {
    const observed = await readLinkedTransaction(tx, id);
    const targetRule = observed?.coversDueDate ? null : requestedRule;
    let expected = expectedDueDate;
    if (logEarly && targetRule && expected === undefined) {
      const preview = await tx.recurringRule.findUnique({ where: { id: targetRule }, select: { nextDue: true } });
      if (preview) expected = formatDateOnly(preview.nextDue);
    }

    const locked = await lockRecurringRules(tx, [observed?.recurringRuleId, targetRule]);
    const existing = await lockLinkedTransaction(tx, id);
    if (!existing) return { error: 'Transaction not found.' };
    if ((existing.recurringRuleId && !locked.has(existing.recurringRuleId))
      || existing.coversDueDate?.getTime() !== observed?.coversDueDate?.getTime()) {
      return { error: 'The transaction’s recurring payment has changed. Reload and try again.' };
    }

    if (existing.coversDueDate && existing.recurringRuleId) {
      if (logEarly) {
        if (base.date > existing.coversDueDate && base.date.getTime() !== existing.date.getTime()) {
          return { error: EARLY_PAYMENT_DATE_ERROR };
        }
        // Still settles the same occurrence; the rule cannot be swapped here.
        ruleId = existing.recurringRuleId;
        coversDueDate = existing.coversDueDate;
      } else {
        const released = await releaseOccurrence(tx, existing.recurringRuleId, existing.coversDueDate);
        if (!released) notice = 'The rule has moved on since, so its next due date was left as is.';
        ruleId = null;
      }
    } else if (logEarly && requestedRule) {
      if (!locked.has(requestedRule)) return { error: 'That recurring rule is no longer active.' };
      const settled = await settleNextOccurrence(tx, requestedRule, fields.type, expected, base.date, id);
      if ('error' in settled) return settled;
      coversDueDate = settled.coversDueDate;
    }

    if (ruleId && (!logEarly || existing.coversDueDate) &&
      (existing.recurringRuleId !== ruleId || existing.date.getTime() !== base.date.getTime())) {
      if (!locked.has(ruleId)) return { error: 'That recurring rule no longer exists.' };
      const taken = await tx.transaction.findFirst({
        where: {
          recurringRuleId: ruleId,
          id: { not: id },
          OR: [{ date: base.date }, { coversDueDate: base.date }],
        },
        select: { id: true },
      });
      if (taken) return { error: `The ${fields.date} payment for this recurring rule is already logged.` };
    }

    // Keep the original lock when only amount/date/etc. change. Re-lock only when
    // the currency changes (old rate no longer applies), the row was never locked,
    // or the anchor has moved since it was logged.
    const keepLock = existing.currency === fields.currency
      && existing.fxRate !== null
      && existing.fxAnchor === lock.fxAnchor;
    const data = { ...base, recurringRuleId: ruleId, coversDueDate };
    await tx.transaction.update({
      where: { id },
      data: keepLock ? data : { ...data, fxRate: lock.fxRate, fxAnchor: lock.fxAnchor },
    });
    // The rule link can change on edit, so reconcile both the old and new rule.
    const affected = new Set([existing.recurringRuleId, ruleId]);
    for (const rule of affected) if (rule) await reconcileInstallmentRule(tx, rule);
    return { ok: true };
  });

  if ('error' in outcome) {
    log.warn('transaction rejected', { id, ruleId: requestedRule ?? undefined, reason: outcome.error });
    return outcome;
  }

  log.info('transaction updated', {
    id,
    description: fields.description,
    amount: signedAmount,
    currency: fields.currency,
    type: fields.type,
    date: fields.date,
    categoryId: fields.categoryId,
    ruleId: ruleId ?? undefined,
    settles: coversDueDate ? (coversDueDate as Date).toISOString().slice(0, 10) : undefined,
    fxRate: lock.fxRate,
    fxAnchor: lock.fxAnchor,
  });

  revalidateTransactionWrites();
  return notice ? { ok: true, notice } : { ok: true };
}

function readLinkedTransaction(tx: Prisma.TransactionClient, id: string) {
  return tx.transaction.findUnique({
    where: { id },
    select: { date: true, recurringRuleId: true, coversDueDate: true, currency: true, fxRate: true, fxAnchor: true },
  });
}

async function lockLinkedTransaction(tx: Prisma.TransactionClient, id: string) {
  // The initial link read only identifies which rules to lock. Another edit may
  // have moved the link while we waited, including from an unlinked row.
  await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${id} FOR UPDATE`;
  return readLinkedTransaction(tx, id);
}

const reviewSchema = z.array(z.string().min(1)).min(1).max(500);

/**
 * Mark rows filed on a guess (plan 07: a Wallet payment filed by history or left
 * in Uncategorised) or converted from another currency as reviewed, for when the
 * guess was right.
 * Editing a row reviews it too; this is the bulk path. Only rows still under
 * review are touched, so the count is what actually changed.
 */
export async function markReviewed(ids: string[]): Promise<{ ok: true; count: number } | { error: string }> {
  await requireAuthenticatedUser();
  const parsed = reviewSchema.safeParse(ids);
  if (!parsed.success) return { error: 'Nothing to mark.' };

  const { count } = await prisma.transaction.updateMany({
    where: { id: { in: parsed.data }, needsReview: true },
    data: { needsReview: false },
  });
  log.info('transactions reviewed', { requested: parsed.data.length, count });
  revalidateTransactionWrites();
  return { ok: true, count };
}

export async function deleteTransaction(id: string) {
  await requireAuthenticatedUser();

  const ruleId = await prisma.$transaction(async (tx) => {
    const observed = await readLinkedTransaction(tx, id);
    const locked = await lockRecurringRules(tx, [observed?.recurringRuleId]);
    const existing = await lockLinkedTransaction(tx, id);
    if (existing?.recurringRuleId && !locked.has(existing.recurringRuleId)) {
      throw new Error('The transaction’s recurring rule has changed. Reload and try again.');
    }

    await tx.transaction.delete({ where: { id } });
    if (existing?.recurringRuleId) {
      // An early-logged payment hands its occurrence back, so the rule is due again.
      if (existing.coversDueDate) await releaseOccurrence(tx, existing.recurringRuleId, existing.coversDueDate);
      await reconcileInstallmentRule(tx, existing.recurringRuleId);
    }
    return existing?.recurringRuleId;
  });

  log.info('transaction deleted', { id, ruleId: ruleId ?? undefined });

  revalidateTransactionWrites();
}
