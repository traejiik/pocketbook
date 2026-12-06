// A token bucket per API token: each token may spend 60 requests, refilled
// continuously at one per second. In memory, which is enough for the single
// supervised web replica (AGENTS.md rule 19); a restart simply refills it.

export const RATE_LIMIT_CAPACITY = 60
export const RATE_LIMIT_WINDOW_MS = 60_000

const buckets = new Map<string, { tokens: number; at: number }>()

/** Spend one request for `tokenId`. False when its bucket is empty. */
export function takeToken(tokenId: string, now: number = Date.now()): boolean {
  const bucket = buckets.get(tokenId) ?? { tokens: RATE_LIMIT_CAPACITY, at: now }
  const refill = ((now - bucket.at) / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_CAPACITY
  bucket.tokens = Math.min(RATE_LIMIT_CAPACITY, bucket.tokens + refill)
  bucket.at = now
  const allowed = bucket.tokens >= 1
  if (allowed) bucket.tokens -= 1
  buckets.set(tokenId, bucket)
  return allowed
}

/** Test hook: forget every bucket. */
export function resetRateLimits(): void {
  buckets.clear()
}
