'use client'

import { useMemo, useReducer, useState } from 'react'
import { PiggyBank, Plus } from 'lucide-react'
import { CategoryForm, type CategoryFormTarget, type CategoryRow } from '@/components/categories/CategoryForm'
import { NoteCard } from '@/components/finance/NoteCard'
import { useTransactionSheet } from '@/components/providers/sheet-context'
import { PotTiles } from '@/components/savings/PotTiles'
import { SavingsHero } from '@/components/savings/SavingsHero'
import { SavingsHistory } from '@/components/savings/SavingsHistory'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { savingsReducer, startSelection } from '@/lib/savings/selection'
import type { SavingsSummary } from '@/lib/savings/summary'
import { savingsScope, yearColumns, yearHeadline, type SavingsMovement } from '@/lib/savings/year'

/**
 * A year of savings, the pots, and every deposit and withdrawal. The chart, the pot tiles
 * and the table are all drawn from one choice of month and pot (`savingsReducer`).
 */
export function SavingsView({ summary, movements, categories, todayMonth, anchorCurrency: anchor }: {
  summary: SavingsSummary
  movements: SavingsMovement[]
  categories: CategoryRow[]
  /** `YYYY-MM`, from the server. */
  todayMonth: string
  anchorCurrency: string
}) {
  const { openNewOfType, openEdit } = useTransactionSheet()
  const { pots, unconvertibleCount } = summary

  const [form, setForm] = useState<CategoryFormTarget | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  function newPot() {
    setForm((last) => ({ key: (last?.key ?? 0) + 1, kind: 'SAVINGS', category: null }))
    setFormOpen(true)
  }

  const chart = useMemo(() => yearColumns({ name: '', total: 0, months: [], items: new Map() }, todayMonth).map((c) => c.month), [todayMonth])
  const reducer = useMemo(() => savingsReducer(chart), [chart])
  const [selection, dispatch] = useReducer(reducer, todayMonth, startSelection)
  // A pot can be deleted, or made into another kind, while it is chosen.
  const chosen = pots.some((p) => p.id === selection.pot) ? selection.pot : null
  const month = chart.includes(selection.month) ? selection.month : todayMonth

  const scope = useMemo(() => savingsScope(movements, pots, chosen, todayMonth, anchor), [movements, pots, chosen, todayMonth, anchor])
  const columns = useMemo(() => yearColumns(scope, todayMonth), [scope, todayMonth])

  function edit(m: SavingsMovement) {
    openEdit({
      id: m.id,
      date: m.date,
      description: m.description,
      note: m.note,
      amount: m.amount,
      currency: m.currency,
      original: m.original,
      type: m.type,
      categoryId: m.categoryId,
      recurringRuleId: null,
      coversDueDate: null,
      recurringRuleName: null,
    })
  }

  return (
    <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      {pots.length === 0 ? (
        <div className="calm-card">
          <Empty
            icon={PiggyBank}
            title="No savings pots yet"
            body="A pot is a savings category. Add one, then log deposits into it."
            action={<Button icon={Plus} onClick={newPot}>New pot</Button>}
          />
        </div>
      ) : (
        <>
          {unconvertibleCount > 0 && (
            <NoteCard className="mb-2.5 md:mb-3">
              {unconvertibleCount} savings {unconvertibleCount === 1 ? 'entry has' : 'entries have'} no exchange rate to {anchor} and {unconvertibleCount === 1 ? 'is' : 'are'} left out of these totals.
            </NoteCard>
          )}
          <PotTiles pots={pots} chosen={chosen} anchor={anchor} onPot={(pot) => dispatch({ type: 'pot', pot })} onNew={newPot}>
            {(tiles, after) => (
              <>
                <ul className="grid auto-rows-[160px] grid-cols-2 grid-rows-[440px] gap-2.5 md:grid-cols-4 md:gap-3 wide:auto-rows-[139px] wide:grid-cols-6 wide:grid-rows-none">
                  <SavingsHero
                    headline={yearHeadline(columns, scope.name, month, anchor)}
                    columns={columns}
                    month={month}
                    anchor={anchor}
                    canWithdraw={pots.some((p) => p.balance > 0)}
                    onMonth={(m) => dispatch({ type: 'month', month: m })}
                    onAdd={() => openNewOfType('SAVINGS')}
                    onWithdraw={() => openNewOfType('WITHDRAWAL')}
                  />
                  {tiles}
                </ul>
                {after}
              </>
            )}
          </PotTiles>
          <SavingsHistory
            scope={scope}
            pots={pots}
            chosen={chosen}
            month={month}
            open={selection.open}
            anchor={anchor}
            onPot={(pot) => dispatch({ type: 'pot', pot })}
            onRow={(m) => dispatch({ type: 'row', month: m })}
            onEdit={edit}
          />
        </>
      )}
      <CategoryForm open={formOpen} target={form} categories={categories} anchorCurrency={anchor} onClose={() => setFormOpen(false)} />
    </div>
  )
}
