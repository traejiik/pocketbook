// Bearer tokens for the `/api/v1` surface (plan 07): iOS Shortcuts cannot hold
// an Auth.js session, so each request carries `Authorization: Bearer pb_…`.
// Only the SHA-256 of a token is stored. A token is 256 random bits, so a fast
// hash is enough; lookup is equality on a unique index, so no timing-safe
// comparison is needed either. Tokens belong to the single owner (rule 11).

import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { takeToken } from './rate-limit'
import type { ApiScope } from './scopes'

const log = logger('api')

export const TOKEN_PREFIX = 'pb_'
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
/** 62^43 > 2^256, so 43 characters hold every 32-byte value. */
const BODY_LENGTH = 43
const TOKEN_PATTERN = new RegExp(`^${TOKEN_PREFIX}[0-9A-Za-z]{${BODY_LENGTH}}$`)

export function hashApiToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** A new token, its display prefix and the hash to store. The token is shown once. */
export function generateApiToken(): { token: string; prefix: string; tokenHash: string } {
  const base = BigInt(62)
  let value = BigInt('0x' + randomBytes(32).toString('hex'))
  let body = ''
  for (let i = 0; i < BODY_LENGTH; i++) {
    body = BASE62[Number(value % base)] + body
    value /= base
  }
  const token = TOKEN_PREFIX + body
  return { token, prefix: token.slice(0, TOKEN_PREFIX.length + 8), tokenHash: hashApiToken(token) }
}

function deny(status: number, error: string): Response {
  return Response.json({ error }, { status })
}

/**
 * Authenticate a `/api/v1` request. Only the `Authorization: Bearer` header is
 * read, never the query string, which ends up in proxy and access logs.
 * Returns the token id, or the error response to send.
 */
export async function requireApiToken(req: Request, scope: ApiScope): Promise<{ tokenId: string } | Response> {
  const header = req.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  const presented = match?.[1]
  if (!presented || !TOKEN_PATTERN.test(presented)) {
    log.warn('api request refused', { reason: header ? 'malformed credentials' : 'no credentials', scope })
    return deny(401, 'Unauthorised')
  }

  const row = await prisma.apiToken.findUnique({
    where: { tokenHash: hashApiToken(presented) },
    select: { id: true, scopes: true, revokedAt: true },
  })
  if (!row || row.revokedAt) {
    log.warn('api request refused', { reason: row ? 'revoked' : 'unknown', scope })
    return deny(401, 'Unauthorised')
  }
  if (!row.scopes.includes(scope)) {
    log.warn('api request refused', { reason: 'missing scope', tokenId: row.id, scope })
    return deny(403, `Token lacks ${scope}`)
  }
  if (!takeToken(row.id)) {
    log.warn('api request refused', { reason: 'rate limited', tokenId: row.id, scope })
    return deny(429, 'Slow down')
  }

  // Bookkeeping only: a failed write must not fail the request.
  prisma.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch((error: unknown) => log.warn('api token touch failed', { tokenId: row.id, error }))
  return { tokenId: row.id }
}
