'use client'

import { useId, useState, useTransition } from 'react'
import { Wand2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createCategoryRule, deleteCategoryRule } from '@/server-actions/category-rules'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { RuleMatch } from '@/lib/categorise/resolve'

export type AutoFileRule = {
  id: string
  pattern: string
  match: RuleMatch
  hitCount: number
  /** ISO timestamp of the last import or save it filed, or null. */
  lastMatchedAt: string | null
}

export const MATCH_LABEL: Record<RuleMatch, string> = {
  CONTAINS: 'contains',
  STARTS: 'starts with',
  EXACT: 'is exactly',
}

export function hitsLabel(rule: Pick<AutoFileRule, 'hitCount' | 'lastMatchedAt'>): string {
  if (rule.hitCount === 0) return 'Not used yet'
  const last = rule.lastMatchedAt
    ? ` · last ${new Date(rule.lastMatchedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`
    : ''
  return `${rule.hitCount} filed${last}`
}

/**
 * The "Auto-file" section of a category's edit form (plan 03). Rules save on
 * their own, not with the form's Save button: they are a list you add to and
 * remove from, and the category's other fields do not affect them.
 */
export function AutoFileRules({ categoryId, initialRules }: { categoryId: string; initialRules: AutoFileRule[] }) {
  const [rules, setRules] = useState(initialRules)
  const [pattern, setPattern] = useState('')
  const [match, setMatch] = useState<RuleMatch>('CONTAINS')
  const [isPending, startTransition] = useTransition()
  const inputId = useId()
  const matchLabelId = useId()

  function add() {
    if (!pattern.trim()) return
    startTransition(async () => {
      const result = await createCategoryRule({ categoryId, pattern, match })
      if ('error' in result) {
        toast.error(result.error)
        return
      }
      setRules((list) => [{ ...result.rule, hitCount: 0, lastMatchedAt: null }, ...list])
      setPattern('')
    })
  }

  function remove(rule: AutoFileRule) {
    startTransition(async () => {
      const result = await deleteCategoryRule(rule.id)
      if ('error' in result) toast.error(result.error)
      setRules((list) => list.filter((r) => r.id !== rule.id))
    })
  }

  return (
    <section aria-labelledby={`${inputId}-heading`} className="space-y-2 pt-1">
      <div>
        <h3 id={`${inputId}-heading`} className="text-[13px] font-medium inline-flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />
          Auto-file
        </h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Imported transactions whose merchant matches are filed here. Rules save as you add or remove them.
        </p>
      </div>

      {rules.length > 0 && (
        <ul className="rounded-[10px] border border-border/60 divide-y divide-border/40">
          {rules.map((rule) => (
            <li key={rule.id} className="flex items-center gap-2 pl-3 pr-1 min-h-11">
              <div className="min-w-0 flex-1 text-[12.5px]">
                <span className="text-muted-foreground">{MATCH_LABEL[rule.match]} </span>
                <span className="mono">{rule.pattern}</span>
                <div className="text-[11px] text-muted-foreground tabular">{hitsLabel(rule)}</div>
              </div>
              <button
                type="button"
                onClick={() => remove(rule)}
                disabled={isPending}
                aria-label={`Remove rule ${MATCH_LABEL[rule.match]} ${rule.pattern}`}
                className="grid place-items-center size-10 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_128px] sm:grid-cols-[128px_minmax(0,1fr)_auto] gap-2 items-end">
        <div className="col-span-2 sm:col-span-1 sm:order-2 space-y-1">
          <Label htmlFor={inputId} className="sr-only">Merchant</Label>
          <Input
            id={inputId}
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
            placeholder="Merchant, e.g. Lidl"
            disabled={isPending}
            className="h-11 md:h-10 min-[1025px]:h-9"
          />
        </div>
        <div className="sm:order-1">
          <span id={matchLabelId} className="sr-only">Match</span>
          <Select value={match} onValueChange={(v) => v && setMatch(v as RuleMatch)}>
            <SelectTrigger aria-labelledby={matchLabelId} className="h-11! md:h-10! min-[1025px]:h-9! w-full text-[12.5px]">
              <SelectValue>{MATCH_LABEL[match]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(MATCH_LABEL) as RuleMatch[]).map((m) => (
                <SelectItem key={m} value={m}>{MATCH_LABEL[m]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={add}
          disabled={isPending || !pattern.trim()}
          className="sm:order-3 h-11 md:h-10 min-[1025px]:h-9"
        >
          Add rule
        </Button>
      </div>
    </section>
  )
}
