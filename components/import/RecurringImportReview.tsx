'use client'

import { useMemo, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { DEFAULT_BACKFILL_MONTHS, MAX_BACKFILL_MONTHS, planRecurringCatchUp } from '@/lib/recurring/backfill'
import { cadenceLabel } from '@/lib/recurring/cadence'
import { commitRecurringImport, type ImportCategory } from '@/server-actions/import'
import type { RecurringPreviewRow } from '@/lib/import/recurring'
import { plural } from '@/lib/format'
import { pastChargesText, ruleItem, type ReviewItem } from '@/lib/import/review'
import { dayText } from './amount'
import { SWITCH_ON_GREY } from './AskCard'
import type { ImportOutcome } from './CsvImportRow'
import { ImportReviewSheet } from './ImportReviewSheet'
import { useImportReview } from './useImportReview'
import { notify } from '@/lib/ui-notify'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  filename: string
  rows: RecurringPreviewRow[]
  categories: ImportCategory[]
  onImported: (result: ImportOutcome) => void
}

type Rule = NonNullable<RecurringPreviewRow['rule']>

/** What a rule's row says beside its category: "day 31 · 6/12 · 4 past". */
export function ruleExtra(rule: Rule, past: number): string {
  const parts: string[] = []
  if (rule.anchorDay != null && rule.anchorDay !== Number(rule.nextDue.slice(-2))) parts.push(`day ${rule.anchorDay}`)
  if (rule.hasInstallment && rule.installmentTotal != null) parts.push(`${rule.installmentPaid ?? 0}/${rule.installmentTotal}`)
  parts.push(past > 0 ? `${past} past` : 'none past')
  return `· ${parts.join(' · ')}`
}

export function RecurringImportReview({ open, onOpenChange, filename, rows, categories, onImported }: Props) {
  const [backfill, setBackfill] = useState(true)
  const [months, setMonths] = useState(DEFAULT_BACKFILL_MONTHS)
  const items = useMemo(() => rows.map(ruleItem), [rows])
  const ruleByLine = useMemo(() => new Map(rows.flatMap((r) => (r.rule ? [[r.line, r.rule] as const] : []))), [rows])

  // The planner is pure, so every change shows exactly what importing would log.
  const plans = useMemo(() => new Map(rows.flatMap((r) => {
    if (r.status !== 'new' || !r.rule) return []
    const { rule } = r
    const plan = planRecurringCatchUp({
      ...rule,
      categoryId: rule.categoryId ?? 'preview',
      installmentPaid: rule.hasInstallment ? rule.installmentPaid ?? 0 : null,
      installmentTotal: rule.hasInstallment ? rule.installmentTotal ?? null : null,
      backfill,
      backfillMonths: months,
    })
    return [[r.line, { charges: plan.transactions.map((t) => t.date), nextDue: plan.nextDue }] as const]
  })), [rows, backfill, months])

  const review = useImportReview({
    items, categories, noun: 'rule',
    async commit(lines, choices) {
      const result = await commitRecurringImport(lines.map((line) => ({
        ...ruleByLine.get(line)!, categoryId: choices[line].categoryId, backfill, backfillMonths: months,
      })))
      if ('error' in result) return result
      if (result.backfilled > 0) notify.success(`${plural(result.backfilled, 'past charge')} logged`)
      onImported(result)
      return null
    },
  })
  const charges = useMemo(() => review.ticked.flatMap((i) => plans.get(i.line)?.charges ?? []), [review.ticked, plans])

  function detail(item: ReviewItem) {
    const rule = ruleByLine.get(item.line)!
    const plan = plans.get(item.line)!
    return { when: `${cadenceLabel(rule)}, ${dayText({ date: plan.nextDue })}`, extra: ruleExtra(rule, plan.charges.length) }
  }

  return (
    <ImportReviewSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import recurring rules"
      filename={filename}
      review={review}
      extraDirty={!backfill || months !== DEFAULT_BACKFILL_MONTHS}
      detail={detail}
      also={(tab) => (charges.length > 0 && tab !== 'ready' ? `Also logs ${plural(charges.length, 'past charge')}.` : null)}
      aboveReady={
        <div className="calm-inset mb-4 px-4 py-2">
          <div className="flex min-h-12 items-center justify-between gap-3">
            <div>
              <Label htmlFor="import-backfill" className="text-[13.5px] leading-5 text-foreground">Log past charges</Label>
              <p id="import-backfill-about" role="status" className="tabular text-[12px] leading-[17px] text-muted-foreground">{pastChargesText(charges, backfill)}</p>
            </div>
            <Switch id="import-backfill" aria-describedby="import-backfill-about" checked={backfill} onCheckedChange={setBackfill} className={SWITCH_ON_GREY} />
          </div>
          {backfill && (
            <div className="flex min-h-12 items-center justify-between gap-3 text-[13.5px] font-medium">
              Months to go back
              <Stepper label="Months to go back" value={months} min={1} max={MAX_BACKFILL_MONTHS} onChange={setMonths} />
            </div>
          )}
        </div>
      }
    />
  )
}
