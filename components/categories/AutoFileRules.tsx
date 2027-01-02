'use client'

import { useId, useState, useTransition } from 'react'
import { X } from 'lucide-react'
import { createCategoryRule, deleteCategoryRule } from '@/server-actions/category-rules'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { RuleMatch } from '@/lib/categorise/resolve'
import { FormError } from '@/components/ui/form-error'
import { settle } from '@/lib/settle'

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
 * Auto-file, the last row under Options in a category's edit form (plan 03). Rules
 * save on their own, not with the form's Save button: they are a list you add to
 * and remove from, and the category's other fields do not affect them.
 */
export function AutoFileRules({ categoryId, initialRules }: { categoryId: string; initialRules: AutoFileRule[] }) {
  const [rules, setRules] = useState(initialRules)
  const [pattern, setPattern] = useState('')
  const [match, setMatch] = useState<RuleMatch>('CONTAINS')
  const [problem, setProblem] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const inputId = useId()

  function add() {
    if (!pattern.trim()) return
    setProblem(null)
    startTransition(async () => {
      const result = await settle(createCategoryRule({ categoryId, pattern, match }))
      if ('error' in result) {
        setProblem(result.error)
        return
      }
      setRules((list) => [{ ...result.rule, hitCount: 0, lastMatchedAt: null }, ...list])
      setPattern('')
    })
  }

  function remove(rule: AutoFileRule) {
    setProblem(null)
    startTransition(async () => {
      const result = await settle(deleteCategoryRule(rule.id))
      if ('error' in result) {
        setProblem(result.error)
        return
      }
      setRules((list) => list.filter((r) => r.id !== rule.id))
    })
  }

  return (
    <div role="group" aria-labelledby={`${inputId}-heading`} className="pt-2">
      <div id={`${inputId}-heading`} className="text-[13px] leading-[19px]">Auto-file</div>
      <p className="text-[12px] leading-[17px] text-muted-foreground">These merchants land here. Saves as you go</p>

      {rules.length > 0 && (
        <ul className="mt-1">
          {rules.map((rule) => (
            <li key={rule.id} className="flex h-11 items-center gap-2.5 xl:h-10">
              <div className="min-w-0 flex-1 truncate text-[13px]" title={rule.pattern}>
                <span className="text-muted-foreground">{MATCH_LABEL[rule.match]} </span>
                <span className="mono text-[12.5px]">{rule.pattern}</span>
              </div>
              <div className="tabular shrink-0 text-[12px] text-muted-foreground">{hitsLabel(rule)}</div>
              {/* 44px to tap, pulled out so the × lines up with the switches above. */}
              <button
                type="button"
                onClick={() => remove(rule)}
                disabled={isPending}
                aria-label={`Remove rule ${MATCH_LABEL[rule.match]} ${rule.pattern}`}
                className="-ml-2.5 -mr-[15px] grid h-full w-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex gap-2">
        <Select value={match} onValueChange={(v) => v && setMatch(v as RuleMatch)}>
          <SelectTrigger aria-label="Match" className="h-11! w-auto shrink-0 rounded-[12px] pl-3 text-[13px]">
            <SelectValue>{MATCH_LABEL[match]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(MATCH_LABEL) as RuleMatch[]).map((m) => (
              <SelectItem key={m} value={m}>{MATCH_LABEL[m]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Merchant"
          value={pattern}
          onChange={(e) => { setPattern(e.target.value); setProblem(null) }}
          // Plain Enter adds the rule; ⌘↵ is the form's own Save.
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); add() } }}
          placeholder="Merchant"
          disabled={isPending}
          className="h-11 min-w-0 flex-1 rounded-[12px] px-3.5"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={add}
          disabled={isPending || !pattern.trim()}
          aria-label="Add rule"
        >
          Add
        </Button>
      </div>
      <FormError className="mt-2">{problem}</FormError>
    </div>
  )
}
