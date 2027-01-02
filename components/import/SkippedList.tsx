'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { ReviewItem, skippedGroups } from '@/lib/import/review'
import { amountText, dayText } from './amount'

const PAGE = 200

/** What will not be imported, by reason. Nothing here needs a decision. */
export function SkippedList({ groups }: { groups: ReturnType<typeof skippedGroups> }) {
  return groups.map((group) => <SkippedGroup key={group.title} {...group} />)
}

function SkippedGroup({ title, unreadable, items }: { title: string; unreadable: boolean; items: ReviewItem[] }) {
  const [shown, setShown] = useState(PAGE)
  const rest = items.length - shown
  return (
    <section className="[&+&]:mt-4">
      <h3 className="mb-1 text-[12.5px] leading-[18px] font-medium text-muted-foreground">{title}</h3>
      <ul>
        {items.slice(0, shown).map((item) => (
          <li key={item.line} className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            {unreadable ? (
              <div className="py-1">
                <div className="tabular text-[13.5px] leading-5 font-medium">Line {item.line}</div>
                <div className="text-[12px] leading-[17px] text-destructive [overflow-wrap:anywhere]">{item.messages.join('. ')}</div>
              </div>
            ) : (
              <>
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] leading-5 font-medium">{item.name}</div>
                  <div className="tabular text-[12px] leading-[17px] text-muted-foreground">{dayText(item)}</div>
                </div>
                <span className="tabular text-[13.5px] text-muted-foreground">{amountText(item.amount, item.currency)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <Button variant="secondary" className="mt-2 w-full" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(rest, PAGE)} more
        </Button>
      )}
    </section>
  )
}
