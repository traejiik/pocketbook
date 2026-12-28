'use server';

import * as z from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';
import { generateApiToken } from '@/lib/api/token';
import { API_SCOPES } from '@/lib/api/scopes';

const log = logger('api-tokens');

const createSchema = z.object({
  name: z.string().trim().min(1, 'Give the token a name.').max(60, 'Keep the name under 60 characters.'),
  scopes: z.array(z.enum(API_SCOPES)).min(1, 'Pick at least one permission.'),
});

/**
 * Create a bearer token for `/api/v1`. The plain token is returned once, here,
 * and never stored or logged; only its SHA-256 is kept.
 */
export async function createApiToken(
  input: z.input<typeof createSchema>,
): Promise<{ ok: true; token: string; prefix: string } | { error: string }> {
  await requireAuthenticatedUser();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { token, prefix, tokenHash } = generateApiToken();
  const scopes = [...new Set(parsed.data.scopes)];
  const row = await prisma.apiToken.create({
    data: { name: parsed.data.name, prefix, tokenHash, scopes },
    select: { id: true },
  });
  log.info('api token created', { id: row.id, prefix, scopes: scopes.join(',') });
  revalidatePath('/settings', 'layout');
  return { ok: true, token, prefix };
}

export async function revokeApiToken(id: string): Promise<{ ok: true } | { error: string }> {
  await requireAuthenticatedUser();
  const { count } = await prisma.apiToken.updateMany({
    where: { id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count === 0) return { error: 'That token is already revoked or gone.' };
  log.info('api token revoked', { id });
  revalidatePath('/settings', 'layout');
  return { ok: true };
}
