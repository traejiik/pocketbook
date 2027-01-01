import { fmtAnchor, fmtCompact, fmtSigned } from '@/lib/format'
import { PREFIXED_AMOUNT, SUFFIXED_AMOUNT } from './amounts'
import type { InsightFacts } from './facts'
import type { InsightPeriod } from './period'

/** A saved note, as the page has it. */
export type InsightNote = {
  id: string
  /** `YYYY-MM`. */
  month: string
  /** The last day covered, `YYYY-MM-DD`. */
  coversTo: string
  content: string
  /** Null for a plain note, and for every note from before facts were saved. */
  facts: InsightFacts | null
  feedback: 'helpful' | 'not-useful' | null
}

/** The three cards' texts. Null for a note without facts: show it as text. */
export function cardTexts(note: Pick<InsightNote, 'content' | 'facts'>): [string, string, string] | null {
  const texts = note.content.split('\n\n').filter(Boolean)
  return note.facts && texts.length === 3 ? [texts[0], texts[1], texts[2]] : null
}

type Bar = { text: string; short: string; height: number }
export type Bars = { label: string; from: Bar; to: Bar }

/** What moved, before and now, as two bars. The taller is 100 high, and none is under 3. */
export function barsOf(facts: InsightFacts, period: InsightPeriod): Bars {
  const [label, before, now] = facts.headline
    ? [facts.headline.name, facts.headline.prevValue, facts.headline.value]
    : ['Expenses', facts.quiet?.prevExpense ?? 0, facts.quiet?.expense ?? 0]
  const tallest = Math.max(before, now) || 1
  const bar = (value: number, short: string): Bar => ({
    text: fmtAnchor(value, facts.anchor),
    short,
    height: Math.max(3, Math.round((value / tallest) * 100)),
  })
  return { label, from: bar(before, period.prev.short), to: bar(now, period.cur.short) }
}

export type Biggest = {
  heading: string
  name: string
  amount: string
  /** 0 to 100. */
  share: number
  of: string
  categoryId: string
}

/** The one expense behind the move, and how much of its category it is. */
export function biggestOf(facts: InsightFacts, period: InsightPeriod): Biggest {
  const money = (n: number) => fmtAnchor(n, facts.anchor)
  const shareOf = (part: number, whole: number) => Math.min(100, Math.max(1, Math.round((part / (whole || part || 1)) * 100)))

  if (!facts.headline) {
    const { biggest, expense } = facts.quiet!
    const share = shareOf(biggest.value, expense)
    return { heading: 'Largest category', name: biggest.name, amount: money(biggest.value), share, of: `${share}% of expenses`, categoryId: biggest.id }
  }

  const { id, name, value, prevValue, largest } = facts.headline
  if (value === 0) {
    return { heading: `Nothing in ${name}`, name: period.prev.short, amount: money(prevValue), share: 0, of: `None in ${period.cur.short}`, categoryId: id }
  }
  const share = shareOf(largest?.amount ?? value, value)
  return {
    heading: `Biggest in ${name}`,
    name: largest?.description ?? 'All of it',
    amount: money(largest?.amount ?? value),
    share,
    of: `${share}% of ${name}`,
    categoryId: id,
  }
}

export type AdvicePictureKind = 'watch' | 'leave' | 'renewal' | 'level' | 'over' | 'tight'
export type Advice = {
  title: string
  picture: AdvicePictureKind
  /** The day of the month a renewal falls on. */
  day: string | null
  /** Whose colour the picture takes. Null for none. */
  categoryId: string | null
}

/** The card's title says the same thing the third request asked the model to recommend. */
export function adviceOf(facts: InsightFacts): Advice {
  const { action, headline } = facts
  const say = (title: string, picture: AdvicePictureKind, categoryId = headline?.id ?? null, dueOn?: string): Advice =>
    ({ title, picture, day: dueOn ? String(Number(dueOn.slice(8))) : null, categoryId })

  switch (action.kind) {
    case 'watch': return say(`Watch ${action.category}`, 'watch', action.categoryId)
    case 'leave-alone': return say(headline ? `Leave ${headline.name} alone` : 'Leave it alone', 'leave')
    case 'renewal': return say(`Decide on ${action.name}`, 'renewal', undefined, action.dueOn)
    case 'no-change': return say('Change nothing', 'level')
    case 'close-gap': {
      const { category, categoryId, renewal } = action
      const picture = action.verdict === 'deficit' ? 'over' : 'tight'
      // In the order the request looks at them (`actionLine` in prompt.ts).
      if (renewal) return say(`Decide on ${renewal.name}`, 'renewal', categoryId, renewal.dueOn)
      if (action.purchase) return say('Hold off on one-offs', picture, categoryId)
      if (!category) return say('Trim day-to-day spending', picture, null)
      if (action.rose) return say(`Bring ${category} down`, picture, categoryId)
      return say(action.verdict === 'deficit' ? `Trim ${category}` : `Keep ${category} steady`, picture, categoryId)
    }
  }
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "10 Jan" for `2027-01-10`. */
export function shortDay(day: string): string {
  return `${Number(day.slice(8))} ${SHORT_MONTHS[Number(day.slice(5, 7)) - 1]}`
}

/** "10 January" for `2027-01-10`. */
export function longDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** A check-in's tile. `short` is the line where there is little room. */
export function tileOf({ coversTo, facts }: Pick<InsightNote, 'coversTo' | 'facts'>): {
  day: string
  line: string
  short: string
  /** Whose move it was, and by how much. */
  category: { id: string; name: string; change: string } | null
} {
  const day = shortDay(coversTo)
  if (!facts) return { day, line: 'Note', short: 'Note', category: null }
  if (!facts.headline) return { day, line: 'Nothing moved much', short: 'No change', category: null }
  const { id, name, value, prevValue } = facts.headline
  const change = fmtSigned(value - prevValue, facts.anchor)
  // A cut-off amount would read as another one.
  const short = change.length > 11 ? fmtCompact(value - prevValue, facts.anchor, { signed: true }) : change
  return { day, line: `${name} ${change}`, short, category: { id, name, change } }
}

export type MarkedText = { text: string; bold?: true; category?: string }[]

/** A text in pieces: amounts in bold, and the categories it is about by their id. */
export function markText(text: string, facts: InsightFacts | null): MarkedText {
  const ids = new Map<string, string>()
  const know = (name: string | null | undefined, id: string | null | undefined) => {
    if (name && id) ids.set(name, id)
  }
  if (facts) {
    const { action } = facts
    if ('category' in action) know(action.category, action.categoryId)
    know(facts.quiet?.biggest.name, facts.quiet?.biggest.id)
    know(facts.also?.name, facts.also?.id)
    know(facts.headline?.name, facts.headline?.id)
  }
  // Longest first, so "Food & Groceries" is never read as "Food".
  const names = [...ids.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const name = names.length > 0 ? `(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])|` : ''
  const marks = new RegExp(`${name}${SUFFIXED_AMOUNT.source}|${PREFIXED_AMOUNT.source}`, 'gu')

  const pieces: MarkedText = []
  let from = 0
  for (const match of text.matchAll(marks)) {
    if (match.index > from) pieces.push({ text: text.slice(from, match.index) })
    const category = ids.get(match[0])
    pieces.push(category ? { text: match[0], category } : { text: match[0], bold: true })
    from = match.index + match[0].length
  }
  if (from < text.length) pieces.push({ text: text.slice(from) })
  return pieces
}

/** The months the page steps through: from the first transaction or note to this one. */
export function monthLimits(notes: Pick<InsightNote, 'month'>[], firstMonth: string | null, today: string): { first: string; last: string } {
  const last = today.slice(0, 7)
  return { first: [last, ...(firstMonth ? [firstMonth] : []), ...notes.map((n) => n.month)].reduce((a, b) => (b < a ? b : a)), last }
}

/** The month of the newest check-in. Without notes, the newest one with transactions. */
export function openingMonth(notes: Pick<InsightNote, 'coversTo'>[], latestDataMonth: string | null, today: string): string {
  const current = today.slice(0, 7)
  if (notes.length > 0) return notes.reduce((a, b) => (b.coversTo > a ? b.coversTo : a), '').slice(0, 7)
  return latestDataMonth && latestDataMonth < current ? latestDataMonth : current
}

/** Feedback after one of its buttons is pressed. Pressing the chosen one takes it back. */
export function afterPress(said: InsightNote['feedback'], pressed: 'helpful' | 'not-useful'): InsightNote['feedback'] {
  return said === pressed ? null : pressed
}

/** A category's colour now, or a neutral one when it is gone. */
export function colorOf(colors: Record<string, string>, id: string): string {
  return colors[id] ?? 'hsl(var(--neutral))'
}
