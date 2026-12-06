// The transaction sheet's use of the resolver. Pure, so the decisions the form
// makes as you type are tested without rendering it.

import { normaliseMerchant } from '@/lib/merchant'
import { kindForType, type TxType } from '@/lib/transactions/type'
import { pickRule, resolveCategory, type ResolverContext } from './resolve'

/** Wait this long after the last keystroke before resolving, so the chips do not flicker. */
export const SHEET_RESOLVE_DELAY_MS = 250

export type SheetFiling = {
  /** A rule matched: select this category and say which rule did it. */
  apply: { categoryId: string; ruleId: string; pattern: string } | null
  /** History only: mark this chip, never select it. */
  suggestedId: string | null
}

const NOTHING: SheetFiling = { apply: null, suggestedId: null }

/**
 * What the sheet should do for this description. Nothing once you have picked a
 * chip yourself, and nothing that points outside the chips on screen (a rule or
 * history entry can name a category that has since changed kind).
 */
export function sheetFiling(
  description: string,
  type: TxType,
  ctx: ResolverContext,
  eligibleIds: ReadonlySet<string>,
  picked: boolean,
): SheetFiling {
  if (picked) return NOTHING
  const hit = resolveCategory(description, type, ctx)
  if (!hit || !eligibleIds.has(hit.categoryId)) return NOTHING
  return hit.source === 'rule'
    ? { apply: { categoryId: hit.categoryId, ruleId: hit.ruleId, pattern: hit.pattern }, suggestedId: null }
    : { apply: null, suggestedId: hit.categoryId }
}

export type RuleOffer = { merchant: string; categoryId: string }

/**
 * After an edit moves a transaction to another category: offer to file this
 * merchant there from now on. Not when the category did not change, the
 * description has nothing to match on, or a rule already files it there.
 */
export function ruleOfferFor(
  before: { categoryId: string },
  after: { description: string; type: TxType; categoryId: string },
  ctx: ResolverContext,
): RuleOffer | null {
  if (before.categoryId === after.categoryId) return null
  const merchant = normaliseMerchant(after.description)
  if (!merchant) return null
  const rule = pickRule(merchant, kindForType(after.type), ctx.rules)
  if (rule?.categoryId === after.categoryId) return null
  return { merchant, categoryId: after.categoryId }
}
