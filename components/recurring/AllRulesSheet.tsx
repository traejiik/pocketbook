'use client'

import { GroupTotal, RuleRow } from '@/components/recurring/GroupTile'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import type { OverviewRule, RuleGroup } from '@/lib/recurring/overview'

/** Every rule of a group. `group` outlives `open`, so the list holds still while it slides away. */
export function AllRulesSheet({ group, anchor, open, onClose, onOpen }: {
  group: RuleGroup | null
  anchor: string
  open: boolean
  onClose: () => void
  onOpen: (rule: OverviewRule) => void
}) {
  const bottom = useIsMobile('(max-width: 1024px)', true)
  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <SheetContent side={bottom ? 'bottom' : 'right'}>
        {group && (
          <>
            <SheetHeader title={group.title} description={`${group.rules.length} rules`} />
            <GroupTotal group={group} anchor={anchor} className="shrink-0 px-5 pt-3 group-data-[side=right]/sheet:px-6" />
            <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] group-data-[side=right]/sheet:px-4">
              {group.rules.map((r) => <RuleRow key={r.id} rule={r} anchor={anchor} ring={44} onOpen={onOpen} className="h-[68px]" />)}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
