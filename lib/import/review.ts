import { fmtDate } from '@/lib/format'
import { isTxType, kindForType } from '@/lib/transactions/type'
import type { PreviewRow } from '@/lib/import/transactions'
import type { RecurringPreviewRow } from '@/lib/import/recurring'

// What an import review shows, worked out from the file's rows and the choices made
// so far. Pure, and safe in the browser: both importers reach Prisma, so only their
// types are used here.

export type Kind = 'INCOME' | 'EXPENSE' | 'SAVINGS'

/** A row of either file, in the one shape the review draws. */
export type ReviewItem = {
  line: number
  status: 'new' | 'duplicate' | 'error'
  /** A skipped row's reason comes first. */
  messages: string[]
  kind: Kind | null
  type: string | null
  name: string
  /** Signed, as shown. */
  amount: number
  currency: string
  /** The payment's day, or a rule's next due date. */
  date: string
  categoryId: string | null
  /** The category name the file used and Pocketbook does not have. */
  unmatchedCategory: string | null
  /** What Remember would save. Empty for a rule, and for a description with no name in it. */
  merchant: string
  suggestedCategoryId: string | null
}

export function transactionItem(row: PreviewRow): ReviewItem {
  return {
    line: row.line, status: row.status, messages: row.messages,
    kind: row.type && isTxType(row.type) ? kindForType(row.type) : null, type: row.type,
    name: row.description, amount: row.amount, currency: row.currency, date: row.date,
    categoryId: row.categoryId, unmatchedCategory: row.unmatchedCategory,
    merchant: row.merchant, suggestedCategoryId: row.suggestedCategoryId,
  }
}

export function ruleItem(row: RecurringPreviewRow): ReviewItem {
  const { rule } = row
  return {
    line: row.line, status: row.status, messages: row.messages,
    kind: rule?.kind ?? null, type: rule?.kind ?? null,
    name: rule?.name ?? '', amount: rule ? (rule.kind === 'INCOME' ? rule.amount : -rule.amount) : 0,
    currency: rule?.currency ?? '', date: rule?.nextDue ?? '',
    categoryId: rule?.categoryId ?? null, unmatchedCategory: row.unmatchedCategory,
    merchant: '', suggestedCategoryId: null,
  }
}

/** What was decided for each new row, by its line in the file. */
export type Choices = Record<number, { include: boolean; categoryId: string | null }>

export function startChoices(items: ReviewItem[]): Choices {
  return Object.fromEntries(items.filter((i) => i.status === 'new').map((i) => [i.line, { include: i.categoryId !== null, categoryId: i.categoryId }]))
}

/** Give these rows a category. That also ticks them. */
export function file(choices: Choices, lines: number[], categoryId: string): Choices {
  return { ...choices, ...Object.fromEntries(lines.map((line) => [line, { include: true, categoryId }])) }
}

export function tickAll(choices: Choices, on: boolean): Choices {
  return Object.fromEntries(Object.entries(choices).map(([line, c]) => [line, { ...c, include: on && c.categoryId !== null }]))
}

/** One question, for every row it answers. */
export type Ask = {
  key: string
  title: string
  /** The name to create, when the file used one Pocketbook does not have. */
  unknown: string | null
  kind: Kind
  lines: number[]
  /** What Remember saves, or null when there is nothing to remember. */
  merchant: string | null
  suggestedCategoryId: string | null
  /** Null when its rows cannot be added up. */
  total: { amount: number; currency: string } | null
}

/**
 * The questions still open, in the order the file first needs them. Rows that share
 * an unknown category name are one question. Without a name, a merchant's payments are
 * one question, and so is each rule, because two rules rarely share a category.
 */
export function asksOf(items: ReviewItem[], choices: Choices, noun: 'transaction' | 'rule'): Ask[] {
  const groups = new Map<string, ReviewItem[]>()
  for (const item of items) {
    if (item.status !== 'new' || !item.kind || choices[item.line]?.categoryId) continue
    const unknown = item.unmatchedCategory?.trim().toLowerCase()
    const about = unknown ? `name:${unknown}`
      : noun === 'rule' ? `line:${item.line}`
      : item.merchant ? `merchant:${item.merchant}`
      : `text:${item.name.trim().toLowerCase()}`
    const key = `${item.kind}|${about}`
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups].map(([key, group]) => {
    const [first] = group
    const unknown = first.unmatchedCategory?.trim() || null
    const alike = group.every((i) => i.currency === first.currency && i.type === first.type)
    return {
      key, unknown, title: unknown ?? first.name, kind: first.kind!, lines: group.map((i) => i.line),
      merchant: unknown ? null : first.merchant || null,
      suggestedCategoryId: unknown ? null : first.suggestedCategoryId,
      total: alike && (noun === 'transaction' || group.length === 1)
        ? { amount: Math.round(group.reduce((sum, i) => sum + i.amount, 0) * 100) / 100, currency: first.currency }
        : null,
    }
  })
}

/** Ready and ticked, ready but left out, waiting for a category, and skipped. */
export type Block = 'in' | 'off' | 'ask' | 'no'
export const MAX_BLOCKS = 24

/**
 * The file as a row of blocks, skipped ones last. Up to 24 rows get one each. A longer
 * file shares out 24 by size, and whatever is in it keeps at least one.
 */
export function blocksOf(items: ReviewItem[], choices: Choices): Block[] {
  const blockOf = (i: ReviewItem): Block => {
    if (i.status !== 'new') return 'no'
    const choice = choices[i.line]
    return !choice?.categoryId ? 'ask' : choice.include ? 'in' : 'off'
  }
  const all = items.map(blockOf)
  if (all.length <= MAX_BLOCKS) return [...all.filter((b) => b !== 'no'), ...all.filter((b) => b === 'no')]

  const present = (['in', 'off', 'ask', 'no'] as const)
    .map((block) => ({ block, rows: all.filter((b) => b === block).length }))
    .filter((p) => p.rows > 0)
  const spare = MAX_BLOCKS - present.length
  const shares = present.map((p) => {
    const exact = (p.rows / all.length) * spare
    return { ...p, size: 1 + Math.floor(exact), rest: exact % 1 }
  })
  const left = MAX_BLOCKS - shares.reduce((n, s) => n + s.size, 0)
  for (const share of [...shares].sort((a, b) => b.rest - a.rest).slice(0, left)) share.size += 1
  return shares.flatMap((s) => Array<Block>(s.size).fill(s.block))
}

export type Tab = 'sort' | 'ready' | 'skipped'

/** The first tab with something in it. */
export function firstTab(counts: { sort: number; ready: number; skipped: number }): Tab {
  return counts.sort > 0 ? 'sort' : counts.ready > 0 ? 'ready' : 'skipped'
}

/** What will not be imported, by reason, with the lines that could not be read last. */
export function skippedGroups(items: ReviewItem[]): { title: string; unreadable: boolean; items: ReviewItem[] }[] {
  const reasons = new Map<string, ReviewItem[]>()
  for (const item of items) {
    if (item.status !== 'duplicate') continue
    const group = reasons.get(item.messages[0])
    if (group) group.push(item)
    else reasons.set(item.messages[0], [item])
  }
  const groups = [...reasons].map(([title, list]) => ({ title, unreadable: false, items: list }))
  const unreadable = items.filter((i) => i.status === 'error')
  return unreadable.length > 0 ? [...groups, { title: "Can't be read", unreadable: true, items: unreadable }] : groups
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** The line under "Log past charges". `charges` are the days the ticked rules would log. */
export function pastChargesText(charges: string[], on: boolean): string {
  if (charges.length === 0) return 'Starts from the next due date'
  // An installment plan always logs the payments already made.
  if (!on) return `Only the ${charges.length} already paid on installments`
  const first = charges.reduce((a, b) => (b < a ? b : a))
  return `Adds ${plural(charges.length, 'charge')}, from ${fmtDate(first)}`
}
