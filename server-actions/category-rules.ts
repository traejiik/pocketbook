'use server';

import * as z from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { createRule, type CreatedRule } from '@/lib/categorise/rules';
import { normaliseMerchant } from '@/lib/merchant';

const log = logger('category-rules');

const ruleSchema = z.object({
  categoryId: z.string().min(1),
  pattern: z.string().trim().min(1, 'Enter a merchant name.').max(100),
  match: z.enum(['EXACT', 'STARTS', 'CONTAINS']).default('CONTAINS'),
});

// No finance cache tag: no cached aggregation reads rules. Settings lists them on
// /settings/data, so the whole Settings layout refreshes. The transaction sheet
// reads them from the app layout, so the Transactions page (where the "Always
// file" offer is made) refreshes too.
function revalidateRules() {
  revalidatePath('/categories');
  revalidatePath('/settings', 'layout');
  revalidatePath('/transactions');
}

export async function createCategoryRule(input: z.input<typeof ruleSchema>): Promise<{ ok: true; rule: CreatedRule } | { error: string }> {
  await requireAuthenticatedUser();
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const result = await createRule(prisma, parsed.data);
  if ('error' in result) {
    log.warn('rule rejected', { categoryId: parsed.data.categoryId, match: parsed.data.match, reason: result.error });
    return result;
  }
  log.info('rule created', { id: result.rule.id, categoryId: result.rule.categoryId, match: result.rule.match, pattern: result.rule.pattern });
  revalidateRules();
  return result;
}

export async function deleteCategoryRule(id: string): Promise<{ ok: true } | { error: string }> {
  await requireAuthenticatedUser();
  const { count } = await prisma.categoryRule.deleteMany({ where: { id } });
  if (count === 0) return { error: 'That rule was already removed.' };
  log.info('rule deleted', { id });
  revalidateRules();
  return { ok: true };
}

const fromDescriptionSchema = z.object({
  categoryId: z.string().min(1),
  description: z.string().trim().min(1).max(200),
});

/**
 * "Always file Lidl under Groceries?" after an edit. The description is
 * normalised to its merchant here, so the rule matches every later
 * "VISA 1234 LIDL BP"-style variant, not just this exact text.
 */
export async function createRuleFromDescription(
  input: z.input<typeof fromDescriptionSchema>,
): Promise<{ ok: true; rule: CreatedRule } | { error: string }> {
  const parsed = fromDescriptionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const merchant = normaliseMerchant(parsed.data.description);
  if (!merchant) return { error: 'That description has no merchant name to match on.' };
  return createCategoryRule({ categoryId: parsed.data.categoryId, pattern: merchant.slice(0, 100), match: 'CONTAINS' });
}
