'use server';

import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { takeToken } from '@/lib/api/rate-limit';
import { checkSetupCode, claimOwner, ensureSetupCode, OwnerSetupError, type SetupField } from '@/lib/owner/setup';
import { printSetupCode } from '@/lib/owner/setup-output';

const log = logger('auth');

// Anyone who can open the page can call these. A code cannot be guessed, so the limit is
// only there to keep the database from being hammered. Checking and creating share it.
const withinLimit = () => takeToken('setup');
const TOO_MANY = 'Too many tries. Wait a minute and try again.';

export async function generateSetupCode() {
  try {
    const result = await ensureSetupCode(prisma);
    if (result.status !== 'issued') return result;

    printSetupCode(result.code);
    return { status: 'issued' as const, expiresAt: result.expiresAt };
  } catch (err) {
    if (err instanceof OwnerSetupError) return { status: 'error' as const, error: err.message };
    log.error('setup code generation failed');
    return { status: 'error' as const, error: 'Could not generate a setup code. Try again.' };
  }
}

/** Check a code before the rest is filled in. It stays valid: only `createOwner` uses it up. */
export async function testSetupCode(code: string): Promise<
  { status: 'ok' | 'wrong' | 'expired' | 'configured' } | { status: 'error'; error: string }
> {
  if (!withinLimit()) return { status: 'error', error: TOO_MANY };
  try {
    const status = await checkSetupCode(prisma, code);
    if (status === 'wrong' || status === 'expired') log.warn('setup code refused', { reason: status });
    return { status };
  } catch {
    log.error('setup code check failed');
    return { status: 'error', error: 'Could not check the code. Try again.' };
  }
}

export interface OwnerRefusal {
  error: string;
  field?: SetupField;
  expired?: boolean;
  configured?: boolean;
}

/** Create the owner. Gives back null when it worked. */
export async function createOwner(formData: FormData): Promise<OwnerRefusal | null> {
  if (!withinLimit()) return { error: TOO_MANY };
  try {
    await claimOwner(prisma, Object.fromEntries(formData));
    log.info('owner setup completed');
    return null;
  } catch (err) {
    if (err instanceof OwnerSetupError) return { error: err.message, ...err.refusal };
    // Prisma errors can contain query arguments. Setup failures must never
    // expose submitted credentials or the generated code.
    log.error('owner setup failed');
    return { error: 'Could not finish setup. Try again.' };
  }
}
