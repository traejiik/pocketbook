import type { Prisma } from '@prisma/client';

/**
 * How every "the owner" read picks its row. Pocketbook has one owner (AGENTS rule
 * 11) and setup claims it under the singleton lock, so there should never be two
 * `User` rows. If one ever appears (a hand-run SQL insert, a bad restore), a bare
 * `findFirst()` returns whichever row Postgres happens to scan first, so sign-in,
 * session validation and insight writes could each pick a different user. Ordering
 * by creation, then id, pins all of them to the original owner.
 */
export const ownerOrder: Prisma.UserOrderByWithRelationInput[] = [{ createdAt: 'asc' }, { id: 'asc' }];
