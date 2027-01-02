'use client'

import { useCallback, useEffect, useOptimistic, useState, useTransition } from 'react'
import { Plus, RepeatIcon } from 'lucide-react'
import { useFabContext } from '@/components/providers/fab-context'
import { AllRulesSheet } from '@/components/recurring/AllRulesSheet'
import { ArchivedRules } from '@/components/recurring/ArchivedRules'
import { ComingUpTile } from '@/components/recurring/ComingUpTile'
import { GroupTile, TILE_ROWS, type GroupId } from '@/components/recurring/GroupTile'
import { RecurringForm, type AnchorRates, type EditableRule, type RecurringFormTarget } from '@/components/recurring/RecurringForm'
import { RecurringHero } from '@/components/recurring/RecurringHero'
import { NewRuleBar, NewRuleTile, PlanTile, SingleTile } from '@/components/recurring/RuleTiles'
import { PageLink } from '@/components/shell/PageLink'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { Segmented } from '@/components/ui/segmented'
import { useToday } from '@/lib/hooks/use-today'
import { recurringOverview, type RecurringFilter, type RuleCategory } from '@/lib/recurring/overview'
import { fitTiles } from '@/lib/recurring/tiles'
import type { SerialisedRule } from '@/lib/recurring/view-model'
import type { CategoryKindName } from '@/lib/transactions/type'
import { notify } from '@/lib/ui-notify'
import { archiveRecurringRule, deleteRecurringRule, unarchiveRecurringRule } from '@/server-actions/recurring'
import { setSubscriptionsCategory } from '@/server-actions/settings'

const FILTERS: { label: string; value: RecurringFilter }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Income', value: 'INCOME' },
  { label: 'Expenses', value: 'EXPENSE' },
  { label: 'Savings', value: 'SAVINGS' },
]

interface Props {
  rules: SerialisedRule[]
  archivedRules: SerialisedRule[]
  categories: { id: string; name: string; color: string; kind: string }[]
  anchorCurrency: string
  rates: AnchorRates
  /** `YYYY-MM-DD`, from the server, so the page and its first render agree. */
  today: string
  /** The category whose rules are subscriptions, or null while nobody has said. */
  subscriptionsId: string | null
}

export function RecurringView({ rules, archivedRules, categories, anchorCurrency: anchor, rates, today: serverToday, subscriptionsId }: Props) {
  const today = useToday(serverToday)
  const [filter, setFilter] = useState<RecurringFilter>('ALL')
  const [groupId, setGroupId] = useState<GroupId>('subscriptions')
  // Goes back by itself when the save fails.
  const [chosen, setChosen] = useOptimistic(subscriptionsId)
  const [isPending, startTransition] = useTransition()

  const [target, setTarget] = useState<RecurringFormTarget | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  // The full list steps aside for a rule opened from it, and comes back after.
  const [listOpen, setListOpen] = useState(false)
  const [fromList, setFromList] = useState(false)

  const overview = recurringOverview(rules, { filter, subscriptionsId: chosen, anchor, today })
  const { groups, asking, singles, plans, shown } = overview
  const tiles = { group: groups.length > 0 || asking !== null, singles: singles.length, plans: plans.length }
  const fits = { wide: fitTiles(6, tiles), tablet: fitTiles(4, tiles), phone: fitTiles(2, tiles) }

  const listed = groups.find((g) => g.id === groupId) ?? null
  // Its button is gone once the group fits in the tile, so the list goes too.
  if (listOpen && (listed?.rules.length ?? 0) <= TILE_ROWS) setListOpen(false)

  const openSheet = useCallback((kind: CategoryKindName, rule: EditableRule | null) => {
    setTarget((t) => ({ key: (t?.key ?? 0) + 1, kind, rule }))
    setSheetOpen(true)
  }, [])
  const openEdit = useCallback((rule: SerialisedRule) => openSheet(rule.kind as CategoryKindName, rule), [openSheet])
  const openNew = useCallback(() => openSheet(filter === 'ALL' ? 'EXPENSE' : filter, null), [openSheet, filter])

  /** `gone` is a rule that was just archived or deleted: the list must not come back for the few it leaves. */
  function closeSheet(gone?: string) {
    setSheetOpen(false)
    if (fromList && listed && listed.rules.filter((r) => r.id !== gone).length > TILE_ROWS) setListOpen(true)
    setFromList(false)
  }

  const { registerFabAction, clearFabAction, ruleRequest, requestRule } = useFabContext()
  useEffect(() => {
    registerFabAction(openNew)
    return () => clearFabAction()
  }, [registerFabAction, clearFabAction, openNew])

  // The phone tab bar can ask for a rule, or a new one, from any page.
  useEffect(() => {
    if (!ruleRequest) return
    requestRule(null)
    if (ruleRequest === 'new') return openNew()
    const rule = rules.find((r) => r.id === ruleRequest)
    if (rule) openEdit(rule)
  }, [ruleRequest, requestRule, rules, openNew, openEdit])

  function pickSubscriptions(category: RuleCategory) {
    startTransition(async () => {
      setChosen(category.id)
      try {
        const result = await setSubscriptionsCategory(category.id)
        if ('error' in result) notify.error('Category not saved', { detail: result.error })
      } catch {
        notify.error('Category not saved', { detail: 'Try again.' })
      }
    })
  }

  async function onArchive(rule: EditableRule) {
    try {
      await archiveRecurringRule(rule.id)
      notify.success(`${rule.name} archived`)
      closeSheet(rule.id)
    } catch {
      notify.error(`${rule.name} not archived`, { detail: 'Try again.' })
    }
  }

  async function onDelete(rule: EditableRule) {
    try {
      const result = await deleteRecurringRule(rule.id)
      if ('error' in result) {
        notify.error(`${rule.name} not deleted`, { detail: result.error })
        return
      }
      notify.success(`${rule.name} deleted`)
      closeSheet(rule.id)
    } catch {
      notify.error(`${rule.name} not deleted`, { detail: 'Try again.' })
    }
  }

  function onRestore(rule: SerialisedRule) {
    startTransition(async () => {
      try {
        const result = await unarchiveRecurringRule(rule.id)
        if ('error' in result) notify.error(`${rule.name} not restored`, { detail: result.error })
        else notify.success(`${rule.name} restored`)
      } catch {
        notify.error(`${rule.name} not restored`, { detail: 'Try again.' })
      }
    })
  }

  return (
    <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-1.5 pb-9 md:px-7">
      {rules.length === 0 ? (
        <div className="calm-card">
          <Empty
            icon={RepeatIcon}
            title="No recurring rules yet"
            body="Add what you pay, earn or save on a schedule, and see what is due next."
            action={(
              <div className="flex flex-col items-center gap-1">
                <Button icon={Plus} onClick={openNew}>New rule</Button>
                <PageLink href="/settings/data" className="inline-flex h-11 items-center rounded-full px-3 text-[13px] font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                  Import from a CSV file
                </PageLink>
              </div>
            )}
          />
        </div>
      ) : (
        <>
          <div className="mb-3 flex h-[52px] items-center justify-between gap-2">
            <Segmented size="xl" label="Filter by type" options={FILTERS} value={filter} onChange={setFilter} className="max-md:flex max-md:w-full max-md:[&>button]:flex-1" />
            <Button variant="surface" icon={Plus} onClick={openNew} className="max-md:hidden">New rule</Button>
          </div>
          <ul className="grid auto-rows-[160px] grid-flow-dense grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3 wide:grid-cols-6">
            <RecurringHero overview={overview} filter={filter} anchor={anchor} onOpen={openEdit} onNew={openNew} />
            <ComingUpTile rules={shown} filter={filter} today={today} anchor={anchor} />
            {tiles.group && (
              <GroupTile
                groups={groups}
                asking={asking}
                shown={groupId}
                onShow={setGroupId}
                anchor={anchor}
                onPick={pickSubscriptions}
                onOpen={openEdit}
                onAll={(id) => { setGroupId(id); setListOpen(true) }}
              />
            )}
            {singles.map((r, i) => <SingleTile key={r.id} rule={r} first={i === 0} fits={fits} anchor={anchor} onOpen={openEdit} />)}
            {plans.map((r, i) => <PlanTile key={r.id} rule={r} index={i} fits={fits} anchor={anchor} today={today} onOpen={openEdit} />)}
            <NewRuleTile fits={fits} onNew={openNew} />
          </ul>
          <NewRuleBar fits={fits} onNew={openNew} />
        </>
      )}

      <ArchivedRules rules={archivedRules} busy={isPending} onOpen={openEdit} onRestore={onRestore} />

      <AllRulesSheet
        group={listed}
        anchor={anchor}
        open={listOpen}
        onClose={() => setListOpen(false)}
        onOpen={(rule) => { setListOpen(false); setFromList(true); openEdit(rule) }}
      />
      <RecurringForm
        open={sheetOpen}
        target={target}
        categories={categories}
        anchorCurrency={anchor}
        rates={rates}
        onClose={() => closeSheet()}
        onArchive={onArchive}
        onDelete={onDelete}
      />
    </div>
  )
}
