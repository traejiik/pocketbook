import * as z from 'zod'
import type { InsightSnapshot } from './data'
import { largestCategory, type Story } from './story'

/**
 * What a note's cards show beside its text: the figures, worked out in code when the
 * note was written and saved with it. They keep the names, amounts and currency of
 * that day, so a card never disagrees with its own text. A category's colour is read
 * live through its `id`.
 *
 * Saved as JSON, so a change of shape needs a new `v`. Anything else, older notes
 * included, reads as no facts and is shown as plain text.
 */
const renewal = z.object({ name: z.string(), amount: z.number(), dueOn: z.string() })

const factsSchema = z.object({
  v: z.literal(1),
  anchor: z.string(),
  /** What moved. Null in a quiet period, and then `quiet` is set. */
  headline: z.object({
    id: z.string(),
    name: z.string(),
    value: z.number(),
    prevValue: z.number(),
    largest: z.object({ description: z.string(), amount: z.number() }).nullable(),
  }).nullable(),
  quiet: z.object({
    expense: z.number(),
    prevExpense: z.number(),
    biggest: z.object({ id: z.string(), name: z.string(), value: z.number() }),
  }).nullable(),
  also: z.object({ id: z.string(), name: z.string() }).nullable(),
  action: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('leave-alone'), description: z.string(), amount: z.number() }),
    renewal.extend({ kind: z.literal('renewal') }),
    z.object({ kind: z.literal('watch'), categoryId: z.string(), category: z.string(), value: z.number(), prevValue: z.number().nullable() }),
    z.object({ kind: z.literal('no-change'), categoryId: z.string(), category: z.string(), value: z.number() }),
    z.object({
      kind: z.literal('close-gap'),
      verdict: z.enum(['deficit', 'tight']),
      gap: z.number(),
      categoryId: z.string().nullable(),
      category: z.string().nullable(),
      value: z.number().nullable(),
      prevValue: z.number().nullable(),
      rose: z.boolean(),
      purchase: z.object({ description: z.string(), amount: z.number() }).nullable(),
      renewal: renewal.nullable(),
    }),
  ]),
}).refine((f) => (f.headline === null) !== (f.quiet === null))

export type InsightFacts = z.infer<typeof factsSchema>

export function factsOf(s: InsightSnapshot, story: Story | null): InsightFacts | null {
  if (!story) return null
  const { headline, also, action } = story
  const biggest = largestCategory(s)
  return {
    v: 1,
    anchor: s.anchor,
    headline: headline && {
      id: headline.id,
      name: headline.name,
      value: headline.value,
      prevValue: headline.prevValue ?? 0,
      largest: headline.largest && { description: headline.largest.description, amount: headline.largest.amount },
    },
    quiet: headline ? null : {
      expense: s.kpis.expense,
      prevExpense: s.prev?.expense ?? 0,
      biggest: { id: biggest.id, name: biggest.name, value: biggest.value },
    },
    also: also && { id: also.id, name: also.name },
    action,
  }
}

export function readFacts(json: unknown): InsightFacts | null {
  const facts = factsSchema.safeParse(json)
  return facts.success ? facts.data : null
}
