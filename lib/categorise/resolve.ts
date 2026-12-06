// Category resolution: which category a description should be filed under.
//
// Two layers, in order:
//   1. Rules you set ("lidl" → Groceries). Deterministic, so callers apply them.
//   2. History: what you filed this merchant under before. Only ever a
//      suggestion; callers must not apply it without you confirming.
//
// Pure and JSON-safe so the browser can run it on the same context the server
// built (plan 03 PR B). The database read lives in ./context.ts.

import { normaliseMerchant } from '@/lib/merchant'
import { kindForType, type CategoryKindName, type TxType } from '@/lib/transactions/type'

export type RuleMatch = 'EXACT' | 'STARTS' | 'CONTAINS'

export type ResolverRule = {
  id: string
  /** Normalised, as stored. */
  pattern: string
  match: RuleMatch
  categoryId: string
  /** The rule's category kind. A rule has no kind of its own, so it follows its category's. */
  kind: CategoryKindName
  /** ISO timestamp; the newer rule wins a tie. */
  createdAt: string
}

/** `${type}|${merchant}` → categoryId → how many transactions in the window. */
export type HistoryIndex = Record<string, Record<string, number>>

export type ResolverContext = { rules: ResolverRule[]; history: HistoryIndex }

export type CategorySuggestion =
  | { source: 'rule'; categoryId: string; ruleId: string; pattern: string; confidence: 1 }
  | { source: 'history'; categoryId: string; confidence: number }

/** A history suggestion needs this many past transactions in its category… */
export const HISTORY_MIN_COUNT = 2
/** …and this share of the merchant's transactions. A wrong guess costs more than none. */
export const HISTORY_MIN_SHARE = 0.7

const MATCH_RANK: Record<RuleMatch, number> = { EXACT: 3, STARTS: 2, CONTAINS: 1 }

/**
 * Whether `pattern` matches `merchant`. Both are normalised, space-separated
 * words, and matching respects word boundaries: "bp" matches "bp" and
 * "shell bp", not "bpost".
 */
export function ruleMatches(merchant: string, pattern: string, match: RuleMatch): boolean {
  if (!merchant || !pattern) return false
  switch (match) {
    case 'EXACT':
      return merchant === pattern
    case 'STARTS':
      return `${merchant} `.startsWith(`${pattern} `)
    case 'CONTAINS':
      return ` ${merchant} `.includes(` ${pattern} `)
  }
}

/** The most specific matching rule: exact > starts > contains, then longer, then newer. */
export function pickRule(merchant: string, kind: CategoryKindName, rules: ResolverRule[]): ResolverRule | null {
  let best: ResolverRule | null = null
  for (const rule of rules) {
    if (rule.kind !== kind || !ruleMatches(merchant, rule.pattern, rule.match)) continue
    if (!best || compareRules(rule, best) < 0) best = rule
  }
  return best
}

function compareRules(a: ResolverRule, b: ResolverRule): number {
  return (MATCH_RANK[b.match] - MATCH_RANK[a.match])
    || (b.pattern.length - a.pattern.length)
    || b.createdAt.localeCompare(a.createdAt)
}

export function historyKey(type: TxType, merchant: string): string {
  return `${type}|${merchant}`
}

/** The category this merchant clearly belongs to by past filing, or null. */
export function historySuggestion(type: TxType, merchant: string, history: HistoryIndex): CategorySuggestion | null {
  const counts = history[historyKey(type, merchant)]
  if (!counts) return null
  let total = 0
  let bestId: string | null = null
  let bestCount = 0
  for (const [categoryId, count] of Object.entries(counts)) {
    total += count
    if (count > bestCount) {
      bestId = categoryId
      bestCount = count
    }
  }
  if (!bestId || bestCount < HISTORY_MIN_COUNT || bestCount / total < HISTORY_MIN_SHARE) return null
  return { source: 'history', categoryId: bestId, confidence: bestCount / total }
}

/** Rule first; history only when no rule matches. Null when the description has no merchant. */
export function resolveCategory(description: string, type: TxType, ctx: ResolverContext): CategorySuggestion | null {
  const merchant = normaliseMerchant(description)
  if (!merchant) return null
  const rule = pickRule(merchant, kindForType(type), ctx.rules)
  if (rule) return { source: 'rule', categoryId: rule.categoryId, ruleId: rule.id, pattern: rule.pattern, confidence: 1 }
  return historySuggestion(type, merchant, ctx.history)
}

/** How many history merchants the browser gets. The busiest win; the rest only lose a hint. */
export const CLIENT_HISTORY_LIMIT = 500

/**
 * The context trimmed for the transaction sheet: every rule, and only the
 * history entries that would produce a suggestion, busiest first. Entries that
 * can never suggest anything are dead weight in every page's payload.
 */
export function compactResolverContext(ctx: ResolverContext, limit = CLIENT_HISTORY_LIMIT): ResolverContext {
  const live: [key: string, counts: Record<string, number>, total: number][] = []
  for (const [key, counts] of Object.entries(ctx.history)) {
    const sep = key.indexOf('|')
    const type = key.slice(0, sep) as TxType
    if (!historySuggestion(type, key.slice(sep + 1), ctx.history)) continue
    live.push([key, counts, Object.values(counts).reduce((a, b) => a + b, 0)])
  }
  live.sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]))
  return { rules: ctx.rules, history: Object.fromEntries(live.slice(0, limit).map(([key, counts]) => [key, counts])) }
}
