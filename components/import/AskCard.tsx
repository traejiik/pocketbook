'use client'

import { ChevronDown, Plus } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { ImportCategory } from '@/server-actions/import'
import { plural } from '@/lib/format'
import type { Ask } from '@/lib/import/review'
import { cn } from '@/lib/utils'
import { amountText, toneOf } from './amount'
import { CategoryDot, CategoryMenu } from './CategoryMenu'

/** The switch's own grey does not show on a grey card. */
export const SWITCH_ON_GREY = 'data-unchecked:bg-foreground/24 dark:data-unchecked:bg-foreground/24'

const KIND: Record<Ask['kind'], string> = { INCOME: 'income', EXPENSE: 'expense', SAVINGS: 'savings' }

interface AskCardProps {
  ask: Ask
  noun: 'transaction' | 'rule'
  categories: ImportCategory[]
  remember: boolean
  onRemember: (on: boolean) => void
  onAccept: (category: ImportCategory) => void
  onPick: (categoryId: string) => void
  onCreate: () => void
  creating: boolean
  /** Another card is creating its category. */
  waiting?: boolean
  error?: string
}

/** One question in To sort: which category a merchant, a rule or an unknown name belongs to. */
export function AskCard({ ask, noun, categories, remember, onRemember, onAccept, onPick, onCreate, creating, waiting, error }: AskCardProps) {
  const list = categories.filter((c) => c.kind === ask.kind)
  const usual = list.find((c) => c.id === ask.suggestedCategoryId)
  const count = plural(ask.lines.length, noun)
  const about = ask.unknown ? `New ${KIND[ask.kind]} category, ${count}` : usual ? `${count}, usually ${usual.name}` : count
  const hasYes = !!ask.unknown || !!usual
  const off = creating || waiting

  return (
    <li data-ask className="calm-inset px-4 pt-3.5 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] leading-[22px] font-medium">{ask.title}</h3>
          <p className="tabular text-[12px] leading-[17px] text-muted-foreground">{about}</p>
        </div>
        {ask.total && (
          <span className={cn('tabular shrink-0 text-[13.5px] leading-[22px]', toneOf(ask.kind))}>{amountText(ask.total.amount, ask.total.currency)}</span>
        )}
      </div>

      <div className={cn('mt-3 grid gap-2', hasYes && list.length > 0 && 'grid-cols-2')}>
        {ask.unknown && (
          <Button variant="tint" className="w-full min-w-0 gap-1.5 px-3" disabled={off} onClick={onCreate}>
            <Plus aria-hidden className="size-3.5" />
            <span className="truncate">{creating ? 'Creating' : `Create ${ask.unknown}`}</span>
          </Button>
        )}
        {usual && (
          <Button variant="tint" className="w-full min-w-0 gap-1.5 px-3" disabled={off} aria-label={`File ${ask.title} under ${usual.name}`} onClick={() => onAccept(usual)}>
            <CategoryDot color={usual.color} />
            <span className="truncate">{usual.name}</span>
          </Button>
        )}
        {list.length > 0 ? (
          <CategoryMenu
            label={hasYes ? `Another category for ${ask.title}` : `Choose a category for ${ask.title}`}
            categories={list}
            value={null}
            onPick={onPick}
            disabled={off}
            className={cn(buttonVariants({ variant: 'surface' }), 'w-full')}
          >
            {hasYes ? 'Another' : 'Choose a category'}
            <ChevronDown aria-hidden className="size-3.5" />
          </CategoryMenu>
        ) : !hasYes && (
          <Button variant="surface" className="w-full" disabled>{`No ${KIND[ask.kind]} categories yet`}</Button>
        )}
      </div>

      {error && <p role="alert" className="pt-2.5 text-[12.5px] leading-[18px] text-destructive">{error}</p>}

      {ask.merchant && (
        <div className="mt-2 -mb-2 flex min-h-11 items-center justify-between gap-3">
          <Label htmlFor={`remember-${ask.key}`} className="text-[13px] font-normal text-foreground">Remember for next time</Label>
          <Switch id={`remember-${ask.key}`} checked={remember} onCheckedChange={onRemember} disabled={off} className={SWITCH_ON_GREY} />
        </div>
      )}
    </li>
  )
}
