'use client'

import { useMemo } from 'react'
import { commitTransactionImport, type ImportCategory } from '@/server-actions/import'
import type { ImportResult, PreviewRow } from '@/lib/import/transactions'
import { plural } from '@/lib/format'
import { transactionItem, type Choices, type ReviewItem } from '@/lib/import/review'
import { dayText } from './amount'
import { ImportReviewSheet } from './ImportReviewSheet'
import { useImportReview } from './useImportReview'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  filename: string
  rows: PreviewRow[]
  categories: ImportCategory[]
  onImported: (result: ImportResult) => void
}

/** What the import sends for the rows that were kept. */
export function transactionPayload(rows: PreviewRow[], lines: number[], choices: Choices) {
  const kept = new Set(lines)
  return rows.filter((r) => kept.has(r.line)).map((r) => ({
    date: r.date, description: r.description, note: r.note, amount: r.amount, currency: r.currency, original: r.original,
    type: r.type, categoryId: choices[r.line].categoryId, recurringRuleId: r.recurringRuleId,
    // The server counts the rule's hit only if the category is still the one it chose.
    categoryRuleId: r.categorySource === 'rule' ? r.categoryRuleId : null,
  }))
}

export function TransactionImportReview({ open, onOpenChange, filename, rows, categories, onImported }: Props) {
  const items = useMemo(() => rows.map(transactionItem), [rows])
  const byLine = useMemo(() => new Map(rows.map((r) => [r.line, r])), [rows])
  const unlinked = useMemo(
    () => [...new Set(rows.filter((r) => r.status === 'new' && r.recurringRuleName && !r.recurringRuleId).map((r) => r.recurringRuleName!))],
    [rows],
  )
  const review = useImportReview({
    items, categories, noun: 'transaction',
    async commit(lines, choices, remembered) {
      const result = await commitTransactionImport(transactionPayload(rows, lines, choices), remembered)
      if ('error' in result) return result
      onImported(result)
      return null
    },
  })
  const saved = Object.keys(review.remembered).length

  function detail(item: ReviewItem) {
    const row = byLine.get(item.line)!
    const byRule = row.categorySource === 'rule' && review.choices[item.line].categoryId === row.categoryId
    return { when: dayText(item), auto: byRule ? `Filed by auto-file rule “${row.rulePattern}”` : undefined }
  }

  return (
    <ImportReviewSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import transactions"
      filename={filename}
      review={review}
      detail={detail}
      also={(tab) => (saved > 0 && tab !== 'sort' ? `Also saves ${plural(saved, 'auto-file rule')}.` : null)}
      // Not a question: these rows import, just without the link.
      aboveReady={unlinked.length > 0 && (
        <p className="pb-3 text-[12.5px] leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">
          No recurring rule named {unlinked.map((name) => `“${name}”`).join(', ')}. Those transactions import without a link.
        </p>
      )}
    />
  )
}
