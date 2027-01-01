'use server';

import * as z from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { CACHE_TAGS, revalidateFinanceTags } from '@/lib/cache';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { Prisma } from '@prisma/client';
import { logger } from '@/lib/logger';
import { randomCategoryColor } from '@/lib/colors';
import { lockRecurringRules } from '@/lib/recurring/locking';

const log = logger('categories');

const categorySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(100),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  kind: z.enum(['INCOME', 'EXPENSE', 'SAVINGS']),
  includeInBalance: z.boolean().default(true),
  includeInSavings: z.boolean().default(true),
});

export type CategoryInput = z.input<typeof categorySchema>;

export async function upsertCategory(input: CategoryInput): Promise<{ ok: true } | { error: string }> {
  await requireAuthenticatedUser();

  const { id, ...fields } = categorySchema.parse(input);
  // Only a savings category can be left out of total savings, and only its form shows
  // the switch, so a category that changes kind must not keep a hidden "off".
  const data = { ...fields, includeInSavings: fields.kind === 'SAVINGS' ? fields.includeInSavings : true };

  try {
    if (id) {
      await prisma.category.update({ where: { id }, data });
    } else {
      await prisma.category.create({ data });
    }
    log.info(id ? 'category updated' : 'category created', {
      id,
      name: data.name,
      kind: data.kind,
      color: data.color,
      includeInBalance: data.includeInBalance,
      includeInSavings: data.includeInSavings,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      log.warn('category rejected', { name: data.name, reason: 'duplicate name' });
      return { error: 'A category with that name already exists.' };
    }
    throw e;
  }

  // `categories` also reaches the carry-over read (`cumulative-net`), which filters
  // on `includeInBalance`, and the KPI and savings reads, which split on
  // `includeInSavings`, so either toggle re-derives every month.
  revalidateFinanceTags(CACHE_TAGS.categories);
  revalidatePath('/categories');
  revalidatePath('/dashboard');
  revalidatePath('/savings');
  revalidatePath('/transactions');
  revalidatePath('/insights');
  return { ok: true };
}

/**
 * Create a category from an import review, so an unknown name in a CSV can be
 * adopted without leaving the sheet. The colour is a palette one no category of
 * that kind uses yet, and can be changed later on the Categories page. An existing category with the
 * same name and kind is returned as-is, so a double click is harmless.
 */
export async function createCategoryFromImport(
  name: string,
  kind: 'INCOME' | 'EXPENSE' | 'SAVINGS',
): Promise<{ id: string; name: string; color: string; kind: 'INCOME' | 'EXPENSE' | 'SAVINGS' } | { error: string }> {
  await requireAuthenticatedUser();

  const parsed = z.object({
    name: z.string().trim().min(1).max(100),
    kind: z.enum(['INCOME', 'EXPENSE', 'SAVINGS']),
  }).safeParse({ name, kind });
  if (!parsed.success) return { error: 'That category name is not valid.' };

  const existing = await prisma.category.findFirst({
    where: { name: { equals: parsed.data.name, mode: 'insensitive' }, kind: parsed.data.kind },
    select: { id: true, name: true, color: true, kind: true },
  });
  if (existing) return { ...existing, kind: existing.kind as 'INCOME' | 'EXPENSE' | 'SAVINGS' };

  const siblings = await prisma.category.findMany({
    where: { kind: parsed.data.kind },
    select: { color: true },
  });
  const created = await prisma.category.create({
    data: {
      name: parsed.data.name,
      kind: parsed.data.kind,
      color: randomCategoryColor(siblings.map((c) => c.color)),
    },
    select: { id: true, name: true, color: true, kind: true },
  });
  log.info('category created from import', { id: created.id, name: created.name, kind: created.kind });

  revalidateFinanceTags(CACHE_TAGS.categories);
  revalidatePath('/categories');
  return { ...created, kind: created.kind as 'INCOME' | 'EXPENSE' | 'SAVINGS' };
}

/**
 * Delete a category. One that transactions or recurring rules still use, archived
 * rules included, needs a replacement of the same kind to move them to: a row's type
 * and its category's kind must agree, so an expense cannot land in an income category.
 */
export async function deleteCategory(
  id: string,
  replacementId?: string,
): Promise<{ ok: true } | { error: string }> {
  await requireAuthenticatedUser();

  const [category, txCount, ruleCount] = await Promise.all([
    prisma.category.findUnique({ where: { id }, select: { kind: true } }),
    prisma.transaction.count({ where: { categoryId: id } }),
    prisma.recurringRule.count({ where: { categoryId: id } }),
  ]);
  if (!category) return { error: 'That category no longer exists.' };

  const inUse = txCount > 0 || ruleCount > 0;
  if (inUse) {
    const replacement = replacementId && replacementId !== id
      ? await prisma.category.findUnique({ where: { id: replacementId }, select: { kind: true } })
      : null;
    if (replacement?.kind !== category.kind) {
      log.warn('category delete rejected', { id, txCount, ruleCount, reason: 'replacement of the same kind required' });
      return { error: `Choose another ${category.kind.toLowerCase()} category to move everything to.` };
    }
  }

  await prisma.$transaction(async (tx) => {
    if (inUse) {
      const rules = await tx.recurringRule.findMany({
        where: { OR: [{ categoryId: id }, { transactions: { some: { categoryId: id } } }] },
        select: { id: true },
      });
      // Use the same rule-before-ledger order as linked payment writes.
      await lockRecurringRules(tx, rules.map(({ id: ruleId }) => ruleId));
      await tx.recurringRule.updateMany({
        where: { categoryId: id },
        data: { categoryId: replacementId },
      });
      await tx.transaction.updateMany({
        where: { categoryId: id },
        data: { categoryId: replacementId },
      });
    }
    await tx.category.delete({ where: { id } });
  });

  log.info('category deleted', {
    id,
    reassignedTo: inUse ? replacementId : undefined,
    reassigned: txCount,
    reassignedRules: ruleCount,
  });

  // Deleting a used category reassigns both transactions and recurring rules.
  revalidateFinanceTags(CACHE_TAGS.categories, CACHE_TAGS.transactions, CACHE_TAGS.recurring);
  revalidatePath('/categories');
  revalidatePath('/dashboard');
  revalidatePath('/savings');
  revalidatePath('/transactions');
  revalidatePath('/recurring');
  return { ok: true };
}
