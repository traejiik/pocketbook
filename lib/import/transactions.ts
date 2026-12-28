import * as z from 'zod'
import { prisma } from '../prisma'
import { lockRate, type FxLock } from '../fx'
import { noteSchema } from '../transactions/note'
import { foreignCurrencyFor, type OriginalMoney } from '../foreign-currencies'
import { TX_TYPES, kindForType, signedForType, type TxType } from '../transactions/type'
import { parseCsvRecords } from '../csv'
import { reconcileInstallmentRule } from '../recurring/installments'
import { lockRecurringRules } from '../recurring/locking'
import { normaliseMerchant } from '../merchant'
import { loadResolverContext } from '../categorise/context'
import { resolveCategory } from '../categorise/resolve'
import { createRule } from '../categorise/rules'

// CSV import runs in three steps so the Settings flow can show a review before
// anything is written:
//
//   parseTransactionRows  — text → per-row values or errors (never throws)
//   classifyImportRows    — read-only DB pass: resolve categories and rules,
//                           flag duplicates (against the ledger and within the file);
//                           rows the file left uncategorised are filed by
//                           auto-file rules, or get a history suggestion (plan 03)
//   commitImportRows      — one transaction; re-validates and re-dedupes because
//                           the reviewed rows come back from the browser
//
// `importTransactions` chains all three for the seed and the CLI script.

export const SUPPORTED_CURRENCIES = ['HUF', 'USD', 'EUR', 'GBP'] as const
export type ImportCurrency = (typeof SUPPORTED_CURRENCIES)[number]
export type ImportType = TxType

const TYPES = TX_TYPES
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export type ImportedRow = {
  date: string
  description: string
  note: string | null
  /** Signed from `type`: income and withdrawals positive, expense and savings negative. */
  amount: number
  currency: ImportCurrency
  /** What a converted payment was paid in, from an export's `original_*` columns. */
  original: OriginalMoney | null
  type: ImportType
  categoryId?: string
  categoryName?: string
  recurringRuleName?: string
}

export type ParsedImportRow = { line: number; value: ImportedRow | null; errors: string[] }

function readOriginal(amount = '', currency = ''): OriginalMoney | null {
  const value = Math.round(Number(amount.replace(/\s/g, '')) * 100) / 100
  const code = foreignCurrencyFor(currency)
  return code && Number.isFinite(value) && value > 0 ? { amount: value, currency: code } : null
}

function isRealDate(iso: string): boolean {
  if (!DATE_RE.test(iso)) return false
  const d = new Date(iso + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

/**
 * Parse CSV text into per-row results. A bad row carries its errors instead of
 * aborting the file. Columns: `date, description, amount, currency, type`, a
 * category as `category_id` or `category` (name), and optional
 * `recurring_rule_name`, `note`, and `original_amount` with `original_currency`
 * (what a converted payment was paid in; ignored unless both are usable). Extra columns are ignored, so an export re-imports.
 */
export function parseTransactionRows(csv: string): ParsedImportRow[] {
  const { headers, records } = parseCsvRecords(csv)
  const missing = ['date', 'description', 'amount', 'currency', 'type'].filter((h) => !headers.includes(h))
  if (records.length > 0 && missing.length > 0) {
    return [{ line: 1, value: null, errors: [`Missing column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}`] }]
  }

  return records.map(({ line, values: v }) => {
    const errors: string[] = []
    if (!isRealDate(v.date)) errors.push(`Invalid date "${v.date}" (expected YYYY-MM-DD)`)
    if (!v.description) errors.push('Description is required')
    if (v.description.length > 200) errors.push('Description is longer than 200 characters')
    const note = noteSchema.safeParse(v.note ?? '')
    if (!note.success) errors.push(note.error.issues[0].message)
    const amount = Number(v.amount.replace(/\s/g, '').replace(/^−/, '-'))
    if (!v.amount || !Number.isFinite(amount) || amount === 0) errors.push(`Invalid amount "${v.amount}"`)
    const currency = v.currency.toUpperCase()
    if (!(SUPPORTED_CURRENCIES as readonly string[]).includes(currency)) errors.push(`Unsupported currency "${v.currency}"`)
    const type = v.type.toUpperCase()
    if (!(TYPES as readonly string[]).includes(type)) errors.push(`Invalid type "${v.type}" (expected INCOME, EXPENSE, SAVINGS or WITHDRAWAL)`)
    // A missing category is not an error: the review sheet offers a picker.
    const categoryId = v.category_id || undefined
    const categoryName = v.category || undefined

    if (errors.length > 0) return { line, value: null, errors }
    return {
      line,
      errors,
      value: {
        date: v.date,
        description: v.description,
        note: note.data ?? null,
        // The sign comes from `type`, never from the file (AGENTS.md §16).
        amount: signedForType(amount, type as ImportType),
        currency: currency as ImportCurrency,
        original: readOriginal(v.original_amount, v.original_currency),
        type: type as ImportType,
        categoryId,
        categoryName,
        recurringRuleName: v.recurring_rule_name || undefined,
      },
    }
  })
}

export type ImportStatus = 'new' | 'duplicate' | 'error'

export type PreviewRow = {
  line: number
  status: ImportStatus
  /** Errors for `error` rows; the reason for `duplicate`; warnings for `new`. */
  messages: string[]
  date: string
  description: string
  note: string | null
  amount: number
  currency: string
  original: OriginalMoney | null
  type: ImportType | null
  /** Resolved category, or null when the file gave none or it matched nothing — the review lets you pick one. */
  categoryId: string | null
  /** The category name the file carried but that matched nothing, so the review can offer to create it. */
  unmatchedCategory: string | null
  /** Normalised merchant (`lib/merchant.ts`): the review groups uncategorised rows by it. */
  merchant: string
  /** Where `categoryId` came from: the file, an auto-file rule, or nowhere yet. */
  categorySource: 'file' | 'rule' | null
  /** The rule that filed this row, so the commit can count its hit. */
  categoryRuleId: string | null
  /** The rule's pattern, for the row marker's label. */
  rulePattern: string | null
  /** What past filing suggests for an uncategorised row. Never applied without you. */
  suggestedCategoryId: string | null
  recurringRuleId: string | null
  recurringRuleName: string | null
}

type DupSource = { date: Date; description: string; amount: unknown; currency: string; type: string }

/**
 * Identity used for duplicate detection: day, description, magnitude, currency,
 * type. The note is left out: adding one to a row does not make it another payment.
 */
function dupKey(t: { date: string; description: string; amount: number; currency: string; type: string }): string {
  return [t.date, t.description.trim().toLowerCase(), Math.abs(t.amount).toFixed(2), t.currency, t.type].join('|')
}

function dupKeyOf(t: DupSource): string {
  return dupKey({
    date: t.date.toISOString().slice(0, 10),
    description: t.description,
    amount: Number(t.amount),
    currency: t.currency,
    type: t.type,
  })
}

type Client = Pick<typeof prisma, 'transaction' | 'category' | 'recurringRule' | 'categoryRule'>

async function existingKeys(client: Client, dates: string[]): Promise<{ keys: Set<string>; ruleDays: Set<string> }> {
  if (dates.length === 0) return { keys: new Set(), ruleDays: new Set() }
  const sorted = [...dates].sort()
  const window = { gte: new Date(sorted[0] + 'T00:00:00Z'), lte: new Date(sorted.at(-1)! + 'T00:00:00Z') }
  const rows = await client.transaction.findMany({
    where: { OR: [{ date: window }, { coversDueDate: window }] },
    select: { date: true, coversDueDate: true, description: true, amount: true, currency: true, type: true, recurringRuleId: true },
  })
  return {
    keys: new Set(rows.map(dupKeyOf)),
    ruleDays: new Set(rows.flatMap((r) => r.recurringRuleId
      ? [r.date, ...(r.coversDueDate ? [r.coversDueDate] : [])].map((day) => `${r.recurringRuleId}|${day.toISOString().slice(0, 10)}`)
      : [])),
  }
}

/**
 * Read-only pass that turns parsed rows into reviewable preview rows: resolves
 * each category (by id, else by name within the row's kind) and rule name, and
 * marks rows that already exist in the ledger or repeat earlier in the file.
 */
export async function classifyImportRows(parsed: ParsedImportRow[], client: Client = prisma): Promise<PreviewRow[]> {
  const valid = parsed.flatMap((p) => (p.value ? [p.value] : []))
  const [categories, rules, existing, resolver] = await Promise.all([
    client.category.findMany({ select: { id: true, name: true, kind: true } }),
    client.recurringRule.findMany({ select: { id: true, name: true, archived: true } }),
    existingKeys(client, valid.map((v) => v.date)),
    loadResolverContext(client),
  ])
  const catById = new Map(categories.map((c) => [c.id, c]))
  const catByName = new Map(categories.map((c) => [`${c.kind}|${c.name.trim().toLowerCase()}`, c]))
  // Prefer an active rule when names collide with archived ones.
  const ruleByName = new Map<string, { id: string; name: string }>()
  for (const r of [...rules].sort((a, b) => Number(b.archived) - Number(a.archived))) {
    ruleByName.set(r.name.trim().toLowerCase(), r)
  }

  const seen = new Set<string>()
  return parsed.map(({ line, value, errors }): PreviewRow => {
    if (!value) {
      return {
        line, status: 'error', messages: errors, date: '', description: '', note: null, amount: 0, currency: '', original: null,
        type: null, categoryId: null, unmatchedCategory: null, recurringRuleId: null, recurringRuleName: null,
        merchant: '', categorySource: null, categoryRuleId: null, rulePattern: null, suggestedCategoryId: null,
      }
    }
    const messages: string[] = []
    let categoryId: string | null = null
    let unmatchedCategory: string | null = null
    let categorySource: PreviewRow['categorySource'] = null
    let categoryRuleId: string | null = null
    let rulePattern: string | null = null
    let suggestedCategoryId: string | null = null
    if (value.categoryId) {
      const cat = catById.get(value.categoryId)
      if (!cat) messages.push(`Category id "${value.categoryId}" not found — pick one`)
      else if (cat.kind !== kindForType(value.type)) messages.push(`"${cat.name}" is not a ${kindForType(value.type).toLowerCase()} category — pick one`)
      else categoryId = cat.id
    } else if (value.categoryName) {
      const cat = catByName.get(`${kindForType(value.type)}|${value.categoryName.trim().toLowerCase()}`)
      if (cat) categoryId = cat.id
      else {
        unmatchedCategory = value.categoryName
        messages.push(`No ${kindForType(value.type).toLowerCase()} category named "${value.categoryName}" — pick one or create it`)
      }
    } else {
      // Only rows the file left uncategorised: an explicit category, even an
      // unknown one, is a decision the file made and a rule must not override.
      const suggestion = resolveCategory(value.description, value.type, resolver)
      if (suggestion?.source === 'rule') {
        categoryId = suggestion.categoryId
        categorySource = 'rule'
        categoryRuleId = suggestion.ruleId
        rulePattern = suggestion.pattern
      } else {
        suggestedCategoryId = suggestion?.categoryId ?? null
        messages.push('No category in the file — pick one')
      }
    }
    if (categoryId && !categorySource) categorySource = 'file'

    let recurringRuleId: string | null = null
    if (value.recurringRuleName) {
      const rule = ruleByName.get(value.recurringRuleName.trim().toLowerCase())
      if (rule) recurringRuleId = rule.id
      else messages.push(`No recurring rule named "${value.recurringRuleName}" — imported without a link`)
    }

    const key = dupKey(value)
    let status: ImportStatus = 'new'
    if (existing.keys.has(key)) {
      status = 'duplicate'
      messages.unshift('Already in your ledger')
    } else if (seen.has(key)) {
      status = 'duplicate'
      messages.unshift('Repeats an earlier row in this file')
    } else if (recurringRuleId && existing.ruleDays.has(`${recurringRuleId}|${value.date}`)) {
      status = 'duplicate'
      messages.unshift(`"${value.recurringRuleName}" is already logged on this day`)
    }
    seen.add(key)

    return {
      line, status, messages,
      date: value.date, description: value.description, note: value.note, amount: value.amount, currency: value.currency, original: value.original,
      type: value.type, categoryId, unmatchedCategory, recurringRuleId, recurringRuleName: value.recurringRuleName ?? null,
      merchant: normaliseMerchant(value.description), categorySource, categoryRuleId, rulePattern, suggestedCategoryId,
    }
  })
}

export const commitRowSchema = z.object({
  date: z.string().refine(isRealDate, 'Invalid date'),
  description: z.string().trim().min(1).max(200),
  note: noteSchema.nullish(),
  amount: z.number().finite().refine((n) => n !== 0, 'Amount is required'),
  currency: z.enum(SUPPORTED_CURRENCIES),
  original: z.object({
    amount: z.number().finite().positive(),
    currency: z.string().refine((code) => foreignCurrencyFor(code) === code, 'Unknown original currency'),
  }).nullish(),
  type: z.enum(TYPES),
  categoryId: z.string().min(1),
  recurringRuleId: z.string().min(1).nullable(),
  /** The auto-file rule that chose `categoryId`; its hit counts only if the category is unchanged. */
  categoryRuleId: z.string().min(1).nullable().optional(),
})
export type CommitRow = z.infer<typeof commitRowSchema>

/** A "Remember" tick from the review: file this merchant under this category next time. */
export const rememberRuleSchema = z.object({
  pattern: z.string().trim().min(1).max(100),
  categoryId: z.string().min(1),
})
export type RememberRule = z.infer<typeof rememberRuleSchema>

export type ImportResult = {
  imported: number
  skipped: number
  errors: string[]
  touchedRules: boolean
  /** Auto-file rules created from Remember ticks. */
  rulesCreated: number
  /** Remember ticks that could not become a rule (e.g. the merchant already files elsewhere). Not row errors. */
  ruleNotes: string[]
}

/**
 * Write reviewed rows in one transaction. Rows arrive from the browser, so each
 * is re-validated, its category and rule re-checked, and duplicates re-detected
 * against the ledger as it is *now*. Every row is stamped with the FX rate of
 * the moment (AGENTS.md §9) and installment counters are reconciled (§15).
 */
export async function commitImportRows(input: unknown[], rememberInput: unknown[] = []): Promise<ImportResult> {
  const errors: string[] = []
  const rows: CommitRow[] = []
  input.forEach((raw, i) => {
    const parsed = commitRowSchema.safeParse(raw)
    if (parsed.success) rows.push(parsed.data)
    else errors.push(`Row ${i + 1}: ${parsed.error.issues.map((e) => e.message).join('; ')}`)
  })
  const remember = rememberInput.flatMap((raw) => {
    const parsed = rememberRuleSchema.safeParse(raw)
    return parsed.success ? [parsed.data] : []
  })

  const locks = new Map<string, FxLock>()
  for (const currency of new Set(rows.map((r) => r.currency))) locks.set(currency, await lockRate(currency))

  const result = await prisma.$transaction(async (tx) => {
    const ruleIds = await lockRecurringRules(tx, rows.map((row) => row.recurringRuleId))
    const [categories, existing] = await Promise.all([
      tx.category.findMany({ select: { id: true, kind: true } }),
      existingKeys(tx, rows.map((r) => r.date)),
    ])
    const kindOf = new Map(categories.map((c) => [c.id, c.kind]))

    let skipped = 0
    const data = []
    // `${ruleId}|${categoryId}` → rows written with the category that rule chose.
    const ruleHits = new Map<string, number>()
    for (const row of rows) {
      if (kindOf.get(row.categoryId) !== kindForType(row.type)) {
        errors.push(`Skipped "${row.description}": category does not exist or does not match ${kindForType(row.type).toLowerCase()}`)
        skipped++
        continue
      }
      const recurringRuleId = row.recurringRuleId && ruleIds.has(row.recurringRuleId) ? row.recurringRuleId : null
      const key = dupKey(row)
      if (existing.keys.has(key) || (recurringRuleId && existing.ruleDays.has(`${recurringRuleId}|${row.date}`))) {
        skipped++
        continue
      }
      existing.keys.add(key)
      if (recurringRuleId) existing.ruleDays.add(`${recurringRuleId}|${row.date}`)
      const lock = locks.get(row.currency)!
      if (row.categoryRuleId) {
        const hit = `${row.categoryRuleId}|${row.categoryId}`
        ruleHits.set(hit, (ruleHits.get(hit) ?? 0) + 1)
      }
      data.push({
        date: new Date(row.date + 'T00:00:00Z'),
        description: row.description,
        note: row.note ?? null,
        amount: signedForType(row.amount, row.type),
        currency: row.currency,
        originalAmount: row.original?.amount ?? null,
        originalCurrency: row.original?.currency ?? null,
        type: row.type,
        categoryId: row.categoryId,
        recurringRuleId,
        fxRate: lock.fxRate,
        fxAnchor: lock.fxAnchor,
        source: 'IMPORT' as const,
      })
    }

    const created = data.length > 0 ? await tx.transaction.createMany({ data, skipDuplicates: true }) : { count: 0 }
    skipped += data.length - created.count
    const touched = new Set(data.flatMap((d) => (d.recurringRuleId ? [d.recurringRuleId] : [])))
    for (const ruleId of touched) await reconcileInstallmentRule(tx, ruleId)

    // A rule's hit counts only when the row kept the category the rule chose; a
    // row you re-filed in the review says the rule was wrong for it.
    const now = new Date()
    for (const [hit, count] of ruleHits) {
      const [id, categoryId] = hit.split('|')
      await tx.categoryRule.updateMany({
        where: { id, categoryId },
        data: { hitCount: { increment: count }, lastMatchedAt: now },
      })
    }

    // Rules from Remember ticks are written with the rows, so cancelling the
    // import leaves no rule behind. A conflict is reported, not fatal.
    let rulesCreated = 0
    const ruleNotes: string[] = []
    for (const rule of remember) {
      const made = await createRule(tx, { ...rule, match: 'CONTAINS' })
      if ('error' in made) ruleNotes.push(made.error)
      else rulesCreated++
    }

    return { imported: created.count, skipped, touchedRules: touched.size > 0, rulesCreated, ruleNotes }
  })

  return { ...result, skipped: result.skipped + (input.length - rows.length), errors }
}

/** Non-interactive import for the seed and CLI: every `new` row with a resolved category is written. */
export async function importTransactions(csv: string): Promise<ImportResult> {
  const preview = await classifyImportRows(parseTransactionRows(csv))
  const errors: string[] = []
  const toCommit: CommitRow[] = []
  let skipped = 0
  for (const row of preview) {
    if (row.status === 'new' && row.categoryId && row.type) {
      toCommit.push({
        date: row.date, description: row.description, note: row.note, amount: row.amount,
        currency: row.currency as ImportCurrency, original: row.original, type: row.type,
        categoryId: row.categoryId, recurringRuleId: row.recurringRuleId, categoryRuleId: row.categoryRuleId,
      })
      continue
    }
    skipped++
    if (row.status !== 'duplicate') errors.push(`Line ${row.line}: ${row.messages.join('; ')}`)
  }
  const result = await commitImportRows(toCommit)
  return { ...result, skipped: result.skipped + skipped, errors: [...errors, ...result.errors] }
}
