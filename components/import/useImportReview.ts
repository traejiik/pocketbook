'use client'

import { useMemo, useRef, useState } from 'react'
import { createCategoryFromImport } from '@/server-actions/categories'
import type { ImportCategory } from '@/server-actions/import'
import type { RememberRule } from '@/lib/import/transactions'
import {
  asksOf, blocksOf, file, firstTab, skippedGroups, startChoices, tickAll,
  type Ask, type Choices, type ReviewItem, type Tab,
} from '@/lib/import/review'

const NO_ANSWER = 'Could not reach Pocketbook. Try again.'

/**
 * A lost connection rejects instead of answering. Pressing Import again is safe, because
 * the server looks for duplicates again as it writes.
 */
export function finish(importing: Promise<{ error: string } | null>): Promise<{ error: string } | null> {
  return importing.catch(() => ({ error: `${NO_ANSWER} Anything already imported is skipped.` }))
}

/** An answered card leaves and the next takes its place, so the second half of a double tap lands on that one. */
export function tooSoon(answeredAt: number, now: number): boolean {
  return now - answeredAt < 350
}

interface ImportReviewOptions {
  items: ReviewItem[]
  categories: ImportCategory[]
  noun: 'transaction' | 'rule'
  /** Runs the import. An error keeps the sheet as it is. */
  commit: (lines: number[], choices: Choices, remembered: RememberRule[]) => Promise<{ error: string } | null>
}

export type ImportReview = ReturnType<typeof useImportReview>

/** Everything decided in an import review. Nothing here is saved until `run`, except a category that was created. */
export function useImportReview({ items, categories: known, noun, commit }: ImportReviewOptions) {
  // A category created here joins the list every row can pick from.
  const [categories, setCategories] = useState(known)
  const [start] = useState(() => startChoices(items))
  const [choices, setChoices] = useState(start)
  /** Cards whose Remember was switched off. It starts on. */
  const [forgotten, setForgotten] = useState<Record<string, boolean>>({})
  const [remembered, setRemembered] = useState<Record<string, RememberRule>>({})
  const [creating, setCreating] = useState<string | null>(null)
  const [askError, setAskError] = useState<{ key: string; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The card that was just answered: what to say about it, and where it stood. */
  const [answered, setAnswered] = useState<{ text: string; index: number } | null>(null)
  const answeredAt = useRef(0)

  const fresh = useMemo(() => items.filter((i) => i.status === 'new'), [items])
  const skipped = useMemo(() => skippedGroups(items), [items])
  const asks = useMemo(() => asksOf(items, choices, noun), [items, choices, noun])
  const ready = useMemo(() => fresh.filter((i) => choices[i.line]?.categoryId), [fresh, choices])
  const ticked = useMemo(() => ready.filter((i) => choices[i.line].include), [ready, choices])
  const blocks = useMemo(() => blocksOf(items, choices), [items, choices])
  const skippedCount = items.length - fresh.length
  const [tab, setTab] = useState<Tab>(() => firstTab({ sort: asks.length, ready: ready.length, skipped: skippedCount }))

  /** Files every row the card stands for, and remembers the merchant if its switch is on. */
  function answer(ask: Ask, category: { id: string; name: string }) {
    answeredAt.current = Date.now()
    setChoices((c) => file(c, ask.lines, category.id))
    setAskError(null)
    setAnswered({ text: `${ask.title} is filed under ${category.name}. ${asks.length - 1} left.`, index: asks.findIndex((a) => a.key === ask.key) })
    const { merchant } = ask
    if (merchant && !forgotten[ask.key]) setRemembered((r) => ({ ...r, [ask.key]: { pattern: merchant, categoryId: category.id } }))
  }

  return {
    noun, categories, choices, asks, ready, ticked, blocks, skipped, skippedCount, tab, setTab,
    total: fresh.length, remembered, creating, askError, busy, error, answered,
    dirty: choices !== start || Object.values(forgotten).includes(true),

    /** The card's list of categories. */
    pick(ask: Ask, categoryId: string) {
      const category = categories.find((c) => c.id === categoryId)
      if (category) answer(ask, category)
    },

    /** The card's blue button. */
    accept(ask: Ask, category: ImportCategory) {
      if (!tooSoon(answeredAt.current, Date.now())) answer(ask, category)
    },

    /** Makes the category the file named, then files the card under it. */
    async create(ask: Ask) {
      if (!ask.unknown || creating || tooSoon(answeredAt.current, Date.now())) return
      setCreating(ask.key)
      setAskError(null)
      const result = await createCategoryFromImport(ask.unknown, ask.kind).catch(() => ({ error: NO_ANSWER }))
      setCreating(null)
      if ('error' in result) {
        setAskError({ key: ask.key, message: result.error })
        return
      }
      setCategories((list) => (list.some((c) => c.id === result.id) ? list : [...list, result].sort((a, b) => a.name.localeCompare(b.name))))
      answer(ask, result)
    },

    remembers: (ask: Ask) => !forgotten[ask.key],
    setRemember: (ask: Ask, on: boolean) => setForgotten((f) => ({ ...f, [ask.key]: !on })),
    forget: (key: string) => setRemembered(({ [key]: _dropped, ...rest }) => rest),

    tickAll: (on: boolean) => setChoices((c) => tickAll(c, on)),
    setChoices,

    async run() {
      if (busy || ticked.length === 0) return
      setBusy(true)
      setError(null)
      const result = await finish(commit(ticked.map((i) => i.line), choices, Object.values(remembered)))
      // After a successful import the sheet leaves as it is, so the button stays off.
      if (!result) return
      setError(result.error)
      setBusy(false)
    },
  }
}
