'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';

const log = logger('insights');

/** Null takes the feedback back. */
export async function setInsightFeedback(id: string, feedback: 'helpful' | 'not-useful' | null): Promise<void> {
  await requireAuthenticatedUser();
  await prisma.aiInsight.update({ where: { id }, data: { feedback } });
  // Feedback is the only signal about whether a model change improved anything.
  log.info('insight feedback', { id, feedback: feedback ?? 'taken back' });
  revalidatePath('/insights');
}
