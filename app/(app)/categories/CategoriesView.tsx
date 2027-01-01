'use client'

import { useState, useTransition, useEffect, useCallback, useId } from 'react'
import { Plus, Pencil, Trash2, ChevronRight } from 'lucide-react'
import { deleteCategory } from '@/server-actions/categories'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fmtAnchor } from '@/lib/format'
import { useFabContext } from '@/components/providers/fab-context'
import { hexToRgba } from '@/lib/colors'
import { notify } from '@/lib/ui-notify'
import type { CategoryKindName } from '@/lib/transactions/type'
import { CategoryForm, type CategoryFormTarget, type CategoryRow } from '@/components/categories/CategoryForm'

interface Props {
  categories: CategoryRow[]
  anchorCurrency?: string
}

const KIND_LABELS: Record<CategoryKindName, string> = {
  INCOME: 'Income', EXPENSE: 'Expense', SAVINGS: 'Savings',
}

const KIND_TONE_VAR: Record<CategoryKindName, string> = {
  INCOME: 'hsl(var(--income))',
  EXPENSE: 'hsl(var(--expense))',
  SAVINGS: 'hsl(var(--savings))',
}

function kindLabel(kind: CategoryKindName) {
  return KIND_LABELS[kind]
}

/** What still uses a category: "3 transactions and 1 recurring rule", or null. */
function usageText({ txCount, ruleCount }: CategoryRow): string | null {
  const parts = [
    txCount > 0 && `${txCount} transaction${txCount === 1 ? '' : 's'}`,
    ruleCount > 0 && `${ruleCount} recurring rule${ruleCount === 1 ? '' : 's'}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' and ') : null
}

export function CategoriesView({ categories, anchorCurrency = 'HUF' }: Props) {
  // The target stays set after closing, so the sheet slides away with its content.
  const [form, setForm] = useState<CategoryFormTarget | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleteDialog, setDeleteDialog] = useState<CategoryRow | null>(null)
  const [replacementId, setReplacementId] = useState('')
  const [isPending, startTransition] = useTransition()
  const moveLabelId = useId()

  const { registerFabAction, clearFabAction } = useFabContext()
  const openForm = useCallback((kind: CategoryKindName, category: CategoryRow | null = null) => {
    setForm((last) => ({ key: (last?.key ?? 0) + 1, kind, category }))
    setFormOpen(true)
  }, [])
  const openNewExpense = useCallback(() => openForm('EXPENSE'), [openForm])
  useEffect(() => {
    registerFabAction(openNewExpense)
    return () => clearFabAction()
  }, [registerFabAction, clearFabAction, openNewExpense])

  const groups: CategoryKindName[] = ['INCOME', 'EXPENSE', 'SAVINGS']

  function openDelete(c: CategoryRow) {
    setDeleteDialog(c)
    setReplacementId('')
  }

  const usage = deleteDialog && usageText(deleteDialog)
  // Only the same kind: a row's type and its category's kind have to agree.
  const replacements = categories.filter((c) => c.kind === deleteDialog?.kind && c.id !== deleteDialog.id)

  function submitDelete() {
    if (!deleteDialog) return
    startTransition(async () => {
      try {
        const result = await deleteCategory(deleteDialog.id, usage ? replacementId : undefined)
        if ('error' in result) {
          notify.error(result.error)
          return
        }
        setDeleteDialog(null)
        setFormOpen(false)
      } catch {
        notify.error('Could not delete the category')
      }
    })
  }

  return (
    <div className="px-4 lg:px-7 pb-9 pt-1 max-w-[1320px] mx-auto">
      <div className="motion-rise space-y-7">
      <div className="flex items-center justify-between">
        <div className="text-[12.5px] text-muted-foreground">
          <span className="text-foreground font-medium tabular">{categories.length}</span> categories · 3 kinds
        </div>
        <button
          type="button"
          onClick={openNewExpense}
          className="inline-flex items-center gap-2 h-9 px-4 rounded-[10px] bg-primary text-primary-foreground font-medium text-[12.5px] hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Plus className="w-3.5 h-3.5" /> New category
        </button>
      </div>

      {groups.map((g) => {
        const list = categories.filter((c) => c.kind === g)
        return (
          <div key={g}>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: KIND_TONE_VAR[g] }} />
              <h2 className="text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground font-medium">
                {KIND_LABELS[g]}
              </h2>
              <span className="mono text-[11px] text-muted-foreground">{list.length}</span>
              <div className="flex-1 h-px bg-border ml-2" />
            </div>
            <div className="calm-card divide-y divide-border/40 overflow-hidden">
              {list.map((category) => (
                <div key={category.id}>
                  {/* Desktop row — hover-reveal edit/delete (canonical) */}
                  <div className="hidden min-[1025px]:grid grid-cols-[44px_1fr_110px_150px_72px] items-center px-5 py-3.5 group hover:bg-accent/40 transition-colors">
                    <div className="flex items-center">
                      <span
                        className="w-8 h-8 rounded-[9px] border border-border/40 flex items-center justify-center"
                        style={{ background: hexToRgba(category.color, 0.14) }}
                      >
                        <span className="w-3 h-3 rounded-full" style={{ background: category.color }} />
                      </span>
                    </div>
                    <div>
                      <div className="text-[13.5px] font-medium">{category.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {kindLabel(category.kind)}
                        {!category.includeInBalance && <> · <span className="text-foreground/70">Not in balance</span></>}
                        {!category.includeInSavings && <> · <span className="text-foreground/70">Not in savings</span></>}
                      </div>
                    </div>
                    <div className="text-[12px] text-muted-foreground tabular">{category.txCount} txns</div>
                    <div className="text-right tabular text-[12.5px] text-foreground/85">
                      {category.txTotalHUF > 0
                        ? fmtAnchor(category.txTotalHUF, anchorCurrency)
                        : <span className="text-muted-foreground">—</span>
                      }
                    </div>
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => openForm(category.kind, category)}
                        aria-label={`Edit ${category.name}`}
                        className="p-2 rounded text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDelete(category)}
                        aria-label={`Delete ${category.name}`}
                        className="p-2 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mobile / tablet row — tap anywhere to edit */}
                  <button
                    type="button"
                    onClick={() => openForm(category.kind, category)}
                    aria-label={`Edit ${category.name} category`}
                    className="min-[1025px]:hidden w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-accent/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
                  >
                    <span
                      className="w-9 h-9 shrink-0 rounded-[9px] border border-border/40 flex items-center justify-center"
                      style={{ background: hexToRgba(category.color, 0.14) }}
                    >
                      <span className="w-3 h-3 rounded-full" style={{ background: category.color }} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-medium truncate">{category.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {kindLabel(category.kind)} · <span className="tabular">{category.txCount}</span> txns
                        {!category.includeInBalance && <> · <span className="text-foreground/70">Not in balance</span></>}
                        {!category.includeInSavings && <> · <span className="text-foreground/70">Not in savings</span></>}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground/60" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => openForm(g)}
                className="w-full px-4 py-2.5 text-[12px] text-muted-foreground hover:text-foreground hover:bg-accent/30 transition cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
              >
                <Plus className="w-3.5 h-3.5" />
                Add {KIND_LABELS[g].toLowerCase()} category
              </button>
            </div>
          </div>
        )
      })}
      </div>

      {/* Deleting from the form opens the dialog over it, so backing out keeps the edits. */}
      <CategoryForm
        open={formOpen}
        target={form}
        categories={categories}
        anchorCurrency={anchorCurrency}
        onClose={() => setFormOpen(false)}
        onDelete={openDelete}
      />

      {/* Delete / reassign dialog */}
      <Dialog open={deleteDialog !== null} onOpenChange={(open) => !open && setDeleteDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{deleteDialog?.name}&rdquo;</DialogTitle>
          </DialogHeader>
          <div className="px-4 pb-2 space-y-3">
            {deleteDialog && usage && replacements.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                This category has {usage}. Before deleting it, add another{' '}
                {deleteDialog.kind.toLowerCase()} category to move to.
              </p>
            ) : usage ? (
              <>
                <p className="text-[13px] text-muted-foreground">
                  This category has {usage}. Choose a replacement category before deleting.
                </p>
                <div className="space-y-1.5">
                  <Label id={moveLabelId}>Move to</Label>
                  <Select value={replacementId} onValueChange={(v) => setReplacementId(v ?? '')}>
                    <SelectTrigger aria-labelledby={moveLabelId}>
                      <SelectValue placeholder="Select replacement">
                        {replacements.find((c) => c.id === replacementId)?.name}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {replacements.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                Nothing uses this category. It will be permanently deleted.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteDialog(null)} disabled={isPending}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={submitDelete}
              disabled={isPending || (!!usage && !replacementId)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
