'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { createRule, type CreatedRule } from '@/lib/categorise/rules';

const log = logger('category-rules');

const ruleSchema = z.object({
  categoryId: z.string().min(1),
  pattern: z.string().trim().min(1, 'Enter a merchant name.').max(100),
  match: z.enum(['EXACT', 'STARTS', 'CONTAINS']).default('CONTAINS'),
});

// No finance cache tag: no cached aggregation reads rules. Settings lists them on
// /settings/data, so the whole Settings layout refreshes.
function revalidateRules() {
  revalidatePath('/categories');
  revalidatePath('/settings', 'layout');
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
