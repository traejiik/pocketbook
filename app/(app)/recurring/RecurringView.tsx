'use client'

import { useState, useTransition, useEffect, useCallback } from 'react'
import { Plus, ArrowUpDown, Check, RepeatIcon, Calendar, RotateCcw, ChevronDown, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Segmented } from '@/components/ui/segmented'
import type { RecurringBudgetSummary } from '@/lib/aggregations'
import { monthlyEquivalent, parseDateOnly, type Cadence } from '@/lib/recurring/dates'
import { cadenceLabel } from '@/lib/recurring/cadence'
import { RecurringForm, type AnchorRates, type RecurringFormTarget } from '@/components/recurring/RecurringForm'
import { RecurringRuleCard } from '@/components/recurring/RecurringRuleCard'
import { AmountDisplay } from '@/components/finance/AmountDisplay'
import { CalmCard } from '@/components/finance/CalmCard'
import { RecurringBudget, CommitmentsLane } from './RecurringBudget'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { PaginationControls } from '@/components/ui/pagination'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from 'sonner'
import { notify } from '@/lib/ui-notify'
import { archiveRecurringRule, unarchiveRecurringRule, deleteRecurringRule } from '@/server-actions/recurring'
import { useFabContext } from '@/components/providers/fab-context'
import type { CardRule } from '@/components/recurring/RecurringRuleCard'
import { civilTodayUtc, fmtAnchor, fmtCur, fmtDate } from '@/lib/format'
import { hexToRgba } from '@/lib/colors'
import type { CategoryKindName } from '@/lib/transactions/type'

type Category = { id: string; name: string; color: string; kind: string }

export type SerialisedRule = Cadence & {
  id: string
  name: string
  amount: number
  currency: string
  nextDue: string          // YYYY-MM-DD
  kind: string
  categoryId: string
  installmentPaid: number | null
  installmentTotal: number | null
  installmentEndsOn: string | null  // YYYY-MM-DD or null
  archived: boolean
  category: Category
  anchorEquivalent: number | null
  hasTransactions: boolean
}

interface Props {
  rules: SerialisedRule[]
  archivedRules: SerialisedRule[]
  categories: Category[]
  budget: RecurringBudgetSummary
  anchorCurrency: string
  rates: AnchorRates
}

function isCompletedInstallment(r: SerialisedRule) {
  return r.installmentTotal != null && (r.installmentPaid ?? 0) >= r.installmentTotal
}

// Both sides are UTC midnights (the due date as stored, today as the viewer's
// calendar day), so the difference is a whole number of days. Comparing local
// midnight with a UTC-midnight date left an hour-or-two remainder for `Math.round`
// to absorb, and only by luck of the offset size.
function daysUntil(dateStr: string) {
  return (parseDateOnly(dateStr).getTime() - civilTodayUtc().getTime()) / 86_400_000
}

function dayText(daysAway: number) {
  if (daysAway < 0) return `${Math.abs(daysAway)}d overdue`
  if (daysAway === 0) return 'today'
  return `in ${daysAway}d`
}

function ruleKindName(kind: 'INCOME' | 'EXPENSE' | 'SAVINGS') {
  return kind === 'INCOME' ? 'income' : kind === 'SAVINGS' ? 'savings' : 'expense'
}

function CompactRuleRow({
  rule,
  anchorCurrency,
  onEdit,
}: {
  rule: SerialisedRule
  anchorCurrency: string
  onEdit: (rule: SerialisedRule) => void
}) {
  const Icon = monthlyEquivalent(1, rule) <= 1 / 3 ? Calendar : RepeatIcon
  const daysAway = daysUntil(rule.nextDue)
  const urgent = daysAway >= 0 && daysAway <= 7
  const amountTone =
    rule.kind === 'INCOME' ? 'hsl(var(--income))'
    : rule.kind === 'SAVINGS' ? 'hsl(var(--savings))'
    : 'hsl(var(--foreground))'

  return (
    <button
      type="button"
      onClick={() => onEdit(rule)}
      className="w-full flex items-center gap-3 px-4 py-3.5 border-t border-border/40 first:border-t-0 text-left active:bg-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <span
        className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0"
        style={{ background: hexToRgba(rule.category.color, 0.14), color: rule.category.color }}
      >
        <Icon className="w-[18px] h-[18px]" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium truncate">{rule.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-muted-foreground">
          <span className="truncate">{cadenceLabel(rule)} · {rule.category.name}</span>
          <span>·</span>
          <span className={cn('tabular', urgent && 'text-warning-ink')}>{dayText(daysAway)}</span>
          {rule.installmentTotal != null && (
            <span className="mono text-[10px] text-warning-ink rounded-full bg-warning/10 px-1.5 py-px">
              {(rule.installmentPaid ?? 0)}/{rule.installmentTotal}
            </span>
          )}
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span className="block tabular text-[15px] font-semibold" style={{ color: amountTone }}>
          {fmtCur(rule.amount, rule.currency as 'HUF' | 'USD' | 'EUR' | 'GBP')}
        </span>
        {rule.currency !== anchorCurrency && rule.anchorEquivalent !== null && (
          <span className="mt-0.5 block text-[10.5px] text-muted-foreground tabular">
            ≈ {fmtAnchor(rule.anchorEquivalent, anchorCurrency)}
          </span>
        )}
      </span>
    </button>
  )
}

function ArchivedCompactRow({
  rule,
  top,
  isPending,
  onRestore,
  onDelete,
}: {
  rule: SerialisedRule
  top: boolean
  isPending: boolean
  onRestore: (id: string) => void
  onDelete?: (id: string, name: string) => void
}) {
  const completed = isCompletedInstallment(rule)
  const RowIcon = completed || monthlyEquivalent(1, rule) <= 1 / 3 ? Calendar : RepeatIcon
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', top && 'border-t border-border/40')}>
      <span
        className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 grayscale"
        style={{ background: hexToRgba(rule.category.color, 0.12), color: rule.category.color }}
      >
        <RowIcon className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium truncate text-foreground/80">{rule.name}</div>
        <div className="text-[11px] text-muted-foreground mt-0.5">
          {cadenceLabel(rule)} · {rule.category.name} · {completed ? `${rule.installmentTotal}/${rule.installmentTotal} done` : 'paused'}
        </div>
      </div>
      {completed ? (
        <span className="shrink-0 mono text-[10px] uppercase tracking-[0.06em] rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-income bg-income/12">
          <Check className="w-3 h-3" />
          Done
        </span>
      ) : (
        <div className="shrink-0 flex items-center gap-1">
          {onDelete && !rule.hasTransactions && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => onDelete(rule.id, rule.name)}
              className="text-[12px] text-destructive font-medium px-2 py-1 rounded-md hover:bg-destructive/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              Delete
            </button>
          )}
          <button
            type="button"
            disabled={isPending}
            onClick={() => onRestore(rule.id)}
            className="text-[12px] text-primary font-medium px-2 py-1 rounded-md hover:bg-accent/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            Restore
          </button>
        </div>
      )}
    </div>
  )
}

export function RecurringView({ rules, archivedRules, categories, budget, anchorCurrency, rates }: Props) {
  type SortKey = 'nextDue' | 'amountDesc' | 'amountAsc' | 'name'
  const [tab, setTab] = useState<'EXPENSE' | 'INCOME' | 'SAVINGS'>('EXPENSE')
  const [sortKey, setSortKey] = useState<SortKey>('nextDue')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [target, setTarget] = useState<RecurringFormTarget | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [isPending, startTransition] = useTransition()

  const restorable = archivedRules.filter((r) => !isCompletedInstallment(r))
  const completed  = archivedRules.filter(isCompletedInstallment)

  const list = rules
    .filter((r) => r.kind === tab)
    .sort((a, b) => {
      switch (sortKey) {
        case 'amountDesc': return b.amount - a.amount
        case 'amountAsc':  return a.amount - b.amount
        case 'name':       return a.name.localeCompare(b.name)
        default:           return a.nextDue.localeCompare(b.nextDue)
      }
    })

  // Mobile-only pagination (10 rules per kind, plus the archived list).
  const RULES_PER_PAGE = 10
  const [mobilePage, setMobilePage] = useState(1)
  const [archivedPage, setArchivedPage] = useState(1)
  useEffect(() => { setMobilePage(1) }, [tab, sortKey])
  useEffect(() => { if (!showArchived) setArchivedPage(1) }, [showArchived])

  const listTotalPages = Math.max(1, Math.ceil(list.length / RULES_PER_PAGE))
  const listPage = Math.min(mobilePage, listTotalPages)
  const pagedList = list.slice((listPage - 1) * RULES_PER_PAGE, listPage * RULES_PER_PAGE)

  const archivedAll = [...restorable, ...completed]
  const archivedTotalPages = Math.max(1, Math.ceil(archivedAll.length / RULES_PER_PAGE))
  const archivedPg = Math.min(archivedPage, archivedTotalPages)
  const pagedArchived = archivedAll.slice((archivedPg - 1) * RULES_PER_PAGE, archivedPg * RULES_PER_PAGE)

  const expenseRules = rules.filter((r) => r.kind === 'EXPENSE')
  const incomeRules  = rules.filter((r) => r.kind === 'INCOME')
  const savingsRules = rules.filter((r) => r.kind === 'SAVINGS')
  const ruleCountLabel = `${list.length} ${ruleKindName(tab)} rule${list.length === 1 ? '' : 's'}`

  const openNew = useCallback(() => {
    setTarget((t) => ({ key: (t?.key ?? 0) + 1, kind: tab, rule: null }))
    setSheetOpen(true)
  }, [tab])

  const { registerFabAction, clearFabAction, ruleRequest, requestRule } = useFabContext()
  useEffect(() => {
    registerFabAction(openNew)
    return () => clearFabAction()
  }, [registerFabAction, clearFabAction, openNew])

  const openEdit = useCallback((rule: SerialisedRule) => {
    setTarget((t) => ({ key: (t?.key ?? 0) + 1, kind: rule.kind as CategoryKindName, rule }))
    setSheetOpen(true)
  }, [])

  // The phone tab bar can ask for a rule, or a new one, from any page.
  useEffect(() => {
    if (!ruleRequest) return
    requestRule(null)
    if (ruleRequest === 'new') return openNew()
    const rule = rules.find((r) => r.id === ruleRequest)
    if (!rule) return
    setTab(rule.kind as CategoryKindName)
    openEdit(rule)
  }, [ruleRequest, requestRule, rules, openNew, openEdit])

  async function onArchive(rule: { id: string; name: string }) {
    await archiveRecurringRule(rule.id)
    notify.success(`Archived ${rule.name}`)
    setSheetOpen(false)
  }

  async function deleteRule(id: string, name: string) {
    try {
      const result = await deleteRecurringRule(id)
      if (result && 'error' in result) {
        toast.error(result.error)
        return
      }
      notify.success(`Deleted ${name}`)
      setSheetOpen(false) // no-op when invoked from the archived list
    } catch {
      toast.error('Could not delete the rule')
    }
  }

  function onDelete(id: string, name: string) {
    startTransition(() => deleteRule(id, name))
  }

  function onRestore(id: string) {
    startTransition(async () => {
      const result = await unarchiveRecurringRule(id)
      if (result && 'error' in result) {
        toast.error(result.error)
        return
      }
      notify.success('Rule restored.')
    })
  }

  return (
    <div className="motion-rise px-4 lg:px-7 pb-9 pt-1 space-y-5 max-w-[920px] min-[1025px]:max-w-[1320px] mx-auto">
      <div className="hidden md:flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-muted-foreground">
          Subscriptions, installments, and recurring income.
        </div>
        <Button onClick={openNew} className="hidden md:inline-flex">
          <Plus className="w-3.5 h-3.5" />
          New rule
        </Button>
      </div>

      {/* Budget summary — committed card + KPI grid */}
      <RecurringBudget
        budget={budget}
        rules={rules}
        counts={{ income: incomeRules.length, expense: expenseRules.length, savings: savingsRules.length }}
        anchorCurrency={anchorCurrency}
      />

      {/* 30-day commitments cash-flow lane */}
      <CommitmentsLane rules={rules} anchorCurrency={anchorCurrency} />

      <div className="hidden md:flex items-center justify-between gap-3 flex-wrap">
        <Segmented
          options={[
            { label: `Expenses · ${expenseRules.length}`, value: 'EXPENSE' as const },
            { label: `Income · ${incomeRules.length}`,    value: 'INCOME'  as const },
            { label: `Savings · ${savingsRules.length}`,  value: 'SAVINGS' as const },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Popover>
          <PopoverTrigger className="inline-flex items-center gap-2 h-9 px-3 rounded-[10px] border border-border/60 text-[12px] text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <ArrowUpDown className="w-3.5 h-3.5" />
            Sort
          </PopoverTrigger>
          <PopoverContent align="end" className="w-52 p-1.5">
            <div className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground px-2 py-1.5">
              Sort by
            </div>
            {([
              { value: 'nextDue',    label: 'Next due' },
              { value: 'amountDesc', label: 'Amount — high to low' },
              { value: 'amountAsc',  label: 'Amount — low to high' },
              { value: 'name',       label: 'Name A–Z' },
            ] as { value: SortKey; label: string }[]).map(opt => (
              <button
                key={opt.value}
                onClick={() => setSortKey(opt.value)}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-[12.5px] hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60"
              >
                <span className={sortKey === opt.value ? 'text-foreground' : 'text-muted-foreground'}>
                  {opt.label}
                </span>
                {sortKey === opt.value && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
              </button>
            ))}
          </PopoverContent>
          </Popover>
      </div>

      <div className="md:hidden">
        <Segmented
          className="grid grid-cols-3 w-full [&>button]:px-1.5"
          options={[
            { label: `Expenses • ${expenseRules.length}`, value: 'EXPENSE' as const },
            { label: `Income • ${incomeRules.length}`, value: 'INCOME' as const },
            { label: `Savings • ${savingsRules.length}`, value: 'SAVINGS' as const },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground px-0.5">
        {ruleCountLabel}
      </div>

      {list.length === 0 ? (
        <Empty
          icon={RepeatIcon}
          title={`No ${tab === 'EXPENSE' ? 'expense' : tab === 'INCOME' ? 'income' : 'savings'} rules`}
          body="Add a recurring rule to track subscriptions, installments, and regular income."
          action={<Button onClick={openNew}>New rule</Button>}
        />
      ) : (
        <>
          <div className="md:hidden">
            <CalmCard className="overflow-hidden">
              {pagedList.map((r) => (
                <CompactRuleRow
                  key={r.id}
                  rule={r}
                  anchorCurrency={anchorCurrency}
                  onEdit={openEdit}
                />
              ))}
            </CalmCard>
          </div>
          <div className="hidden md:grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-3 gap-4">
            {list.map((r) => (
              <RecurringRuleCard
                key={r.id}
                rule={r as CardRule}
                hufEquivalent={r.anchorEquivalent}
                daysAway={daysUntil(r.nextDue)}
                onEdit={(c) => openEdit(c as SerialisedRule)}
                anchorCurrency={anchorCurrency}
              />
            ))}
          </div>
        </>
      )}

      <PaginationControls page={listPage} totalPages={listTotalPages} onChange={setMobilePage} className="md:hidden mt-3" />

      {/* Archived rules — paused/removed (restorable) and completed installments (terminal) */}
      {archivedRules.length > 0 && (
        <div className="pt-2 border-t border-border">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="inline-flex items-center gap-2 text-[12.5px] text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-md py-1"
          >
            <ChevronDown className={cn('w-4 h-4 transition-transform', showArchived ? '' : '-rotate-90')} />
            Archived · {archivedRules.length}
          </button>

          {showArchived && (
            <>
              {/* Mobile — compact flat rows, paused then completed */}
              <div className="md:hidden">
                <CalmCard className="mt-3 overflow-hidden">
                  {pagedArchived.map((r, i) => (
                    <ArchivedCompactRow
                      key={r.id}
                      rule={r}
                      top={i > 0}
                      isPending={isPending}
                      onRestore={onRestore}
                      onDelete={onDelete}
                    />
                  ))}
                </CalmCard>
                <PaginationControls page={archivedPg} totalPages={archivedTotalPages} onChange={setArchivedPage} className="mt-3" />
              </div>

              {/* Tablet/desktop — grouped cards */}
              <div className="mt-3 space-y-5 hidden md:block">
                {restorable.length > 0 && (
                  <ArchivedGroup
                    label="Paused or removed"
                    rules={restorable}
                    anchorCurrency={anchorCurrency}
                    isPending={isPending}
                    onRestore={onRestore}
                    onDelete={onDelete}
                  />
                )}
                {completed.length > 0 && (
                  <ArchivedGroup
                    label="Completed installments"
                    rules={completed}
                    anchorCurrency={anchorCurrency}
                    isPending={isPending}
                    onRestore={onRestore}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}

      <RecurringForm
        open={sheetOpen}
        target={target}
        categories={categories}
        anchorCurrency={anchorCurrency}
        rates={rates}
        onClose={() => setSheetOpen(false)}
        onArchive={onArchive}
        onDelete={(rule) => deleteRule(rule.id, rule.name)}
      />
    </div>
  )
}

function ArchivedGroup({
  label,
  rules,
  anchorCurrency,
  isPending,
  onRestore,
  onDelete,
}: {
  label: string
  rules: SerialisedRule[]
  anchorCurrency: string
  isPending: boolean
  onRestore: (id: string) => void
  onDelete?: (id: string, name: string) => void
}) {
  return (
    <div className="space-y-3">
      <div className="text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground px-0.5">
        {label} · {rules.length}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 min-[1025px]:grid-cols-3 gap-4">
        {rules.map((r) => {
          const completed = isCompletedInstallment(r)
          return (
            <div key={r.id} className="calm-card p-5 flex flex-col gap-3 opacity-[0.92] overflow-hidden">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(
                      'w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0',
                      completed && 'grayscale',
                    )}
                    style={{ background: hexToRgba(r.category.color, 0.12), color: r.category.color }}
                  >
                    {monthlyEquivalent(1, r) <= 1 / 3 ? <Calendar className="w-4 h-4" /> : <RepeatIcon className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium truncate text-foreground/80">{r.name}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">
                      {cadenceLabel(r)} · {r.category.name}
                    </div>
                  </div>
                </div>
                {completed ? (
                  <span className="shrink-0 mono text-[10px] uppercase tracking-[0.06em] rounded-full px-2 py-0.5 inline-flex items-center gap-1 text-income bg-income/12">
                    <Check className="w-3 h-3" />
                    Done
                  </span>
                ) : (
                  <span className="shrink-0 mono text-[10px] uppercase tracking-[0.06em] text-muted-foreground rounded-full px-2 py-0.5 border border-border">
                    Paused
                  </span>
                )}
              </div>

              <div className="flex items-baseline justify-between">
                <AmountDisplay
                  value={r.amount}
                  currency={r.currency as 'HUF' | 'USD' | 'EUR' | 'GBP'}
                  tone={r.kind === 'INCOME' ? 'income' : 'expense'}
                  size="md"
                />
                {r.currency !== anchorCurrency && r.anchorEquivalent !== null && (
                  <div className="text-[10.5px] text-muted-foreground tabular">≈ {fmtAnchor(r.anchorEquivalent, anchorCurrency)}</div>
                )}
              </div>

              {r.installmentTotal != null && (
                <div className="pt-3 border-t border-border/40">
                  <div className="h-1.5 rounded-full overflow-hidden bg-secondary">
                    <div
                      className={cn('h-full rounded-full', completed ? 'bg-income' : 'bg-warning')}
                      style={{
                        width: completed
                          ? '100%'
                          : `${Math.min(100, ((r.installmentPaid ?? 0) / r.installmentTotal) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="text-[10.5px] text-muted-foreground mt-1.5">
                    {completed
                      ? `Completed ${r.installmentTotal}/${r.installmentTotal}${r.installmentEndsOn ? ` · finished ${fmtDate(r.installmentEndsOn)}` : ''}`
                      : `${r.installmentPaid ?? 0}/${r.installmentTotal} paid`}
                  </div>
                </div>
              )}

              {!completed && (
                <div className="mt-1 flex gap-2">
                  <button
                    type="button"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 rounded-[9px] text-[12px] text-muted-foreground hover:text-foreground border border-border/60 bg-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    disabled={isPending}
                    onClick={() => onRestore(r.id)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                  {onDelete && !r.hasTransactions && (
                    <button
                      type="button"
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[9px] text-[12px] text-destructive hover:bg-destructive/10 border border-border/60 bg-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      disabled={isPending}
                      onClick={() => onDelete(r.id, r.name)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
