'use server';

import { prisma } from '@/lib/prisma';
import { requireAuthenticatedUser } from '@/lib/require-auth';
import { logger } from '@/lib/logger';

const log = logger('insights');

export async function setInsightFeedback(id: string, feedback: 'helpful' | 'not-useful') {
  await requireAuthenticatedUser();
  await prisma.aiInsight.update({ where: { id }, data: { feedback } });
  // Feedback is the only signal about whether a model change improved anything.
  log.info('insight feedback', { id, feedback });
}
