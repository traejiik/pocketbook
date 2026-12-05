// Writing auto-file rules. Shared by the Categories / Settings actions and the
// CSV import commit, so every path normalises and checks conflicts the same way.

import { Prisma, type PrismaClient } from '@prisma/client'
import { normaliseMerchant } from '@/lib/merchant'
import type { RuleMatch } from './resolve'

type Client = Pick<PrismaClient, 'categoryRule' | 'category'> | Prisma.TransactionClient

export type RuleInput = { categoryId: string; pattern: string; match: RuleMatch }

export type CreatedRule = { id: string; pattern: string; match: RuleMatch; categoryId: string }

export type CreateRuleResult = { ok: true; rule: CreatedRule } | { error: string }

/**
 * Create a rule from raw text. The pattern is normalised exactly like the
 * descriptions it will be compared with. A pattern already used, with the same
 * match type, by any category of the same kind is a conflict: which of two
 * categories "lidl" files to would otherwise depend on which rule is newer.
 */
export async function createRule(client: Client, input: RuleInput): Promise<CreateRuleResult> {
  const pattern = normaliseMerchant(input.pattern)
  if (!pattern) return { error: 'That text has nothing to match on. Use the merchant name, e.g. “Lidl”.' }

  const category = await client.category.findUnique({ where: { id: input.categoryId }, select: { kind: true } })
  if (!category) return { error: 'That category no longer exists.' }

  const clash = await client.categoryRule.findFirst({
    where: { pattern, match: input.match, category: { kind: category.kind } },
    select: { categoryId: true, category: { select: { name: true } } },
  })
  if (clash) {
    return clash.categoryId === input.categoryId
      ? { error: `“${pattern}” is already a rule for this category.` }
      : { error: `“${pattern}” already files to ${clash.category.name}. Remove that rule first.` }
  }

  try {
    const rule = await client.categoryRule.create({
      data: { pattern, match: input.match, categoryId: input.categoryId },
      select: { id: true, pattern: true, match: true, categoryId: true },
    })
    return { ok: true, rule }
  } catch (e) {
    // Two creates racing past the check above.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { error: `“${pattern}” is already a rule for this category.` }
    }
    throw e
  }
}
