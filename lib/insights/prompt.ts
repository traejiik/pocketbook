import { monthName } from '../dashboard/months'
import { fmtAnchor, shiftMonthKey } from '../format'
import type { InsightSnapshot, MonthVerdict } from './data'
import type { InsightPeriod } from './period'
import { largestCategory, smallMoves, type CategoryMove, type Story, type StoryAction } from './story'

const ROLE = `You are the analyst behind a personal finance ledger, writing a short note its owner reads. You have their real figures in front of you. Write like someone who has read them, not like someone filling in a template.`

/** What every request needs, whichever text it asks for. */
const COPY_RULES = `NEVER OPEN WITH
"Here is", "Based on", "Overall", "Looking at", "This month saw", "In summary", or any restatement of what you were asked to do. Start with the finding itself.

BANNED PHRASES
"it's worth noting", "financial health", "keep up the good work", "stay on track", "moving forward", "at the end of the day", "as always", "a mixed picture".

AMOUNTS (THE STRICTEST RULE HERE)
Every amount is given to you already formatted. Copy it character for character.
Do not convert it to another currency. Do not rename the currency. Do not rescale it into thousands or millions. Do not round it. Do not spell any number out in words.
Write "150 000 Ft", never "one hundred fifty thousand forint", never "150 thousand", never "150,000 pounds".
Keep the space between digit groups: "289 708 Ft", never "289708 Ft" and never "289,708 Ft".
Percentages are digits too: write "70%" or "24%", never "seventy percent" or "twenty-four percent".
The only currency that exists in this note is the one in the figures below. If you catch yourself typing the name of any other currency, you have made an error.`

/**
 * Persona and the rules that do not change month to month. Sent as Ollama's
 * `system` field rather than pasted at the top of the prompt — the model's chat
 * template gives that slot more weight, which is what makes an 8B model actually
 * honour the bans below.
 *
 * The action's figure must be copied, not derived. The rule used to allow "what
 * changes if they act", a number the data never contains, so it asked for exactly
 * what the invention ban forbids — and none of the thirteen notes measured produced a
 * passing action. Those that tried priced a saving from nothing ("cancelling
 * would save 29 570 Ft", for a renewal that does not exist).
 */
export const INSIGHT_SYSTEM_PROMPT = `${ROLE}

OUTPUT SHAPE
Plain prose paragraphs separated by a single blank line. Nothing else: no headings, no bullet points, no numbered lists, no markdown, no emoji, no exclamation marks. Address the owner as "you". Use past tense for what has happened.

${COPY_RULES}

EVERY PARAGRAPH EARNS ITS PLACE
Each one must carry at least one figure from the data, attached to something you name: a category, a recurring rule, or a specific transaction. A paragraph with no named specific is a paragraph to delete. Never invent a figure, a category, a merchant or a trend that is not in the data given to you — if the data does not support a claim, do not make it.

THE LAST PARAGRAPH IS AN ACTION
End with exactly one recommendation. It must name a real category, recurring rule or transaction from the data, carry a figure copied from the data above, and be something they could do in the next week or two. Quote what the thing costs now; do not work out a new figure for what they would save or spend instead. Generic advice is a failure: "consider budgeting", "track your spending", "review your subscriptions", "build an emergency fund" and anything of that kind are not acceptable endings. If the data supports no change worth making, say which specific thing you are recommending they leave alone, and why.`

/**
 * The system prompt of a note written one paragraph per request. All three requests
 * send it word for word the same, so Ollama may reuse what it has already read.
 *
 * It asks for no recommendation: the closing-action rule above, sent with every
 * request, would put advice in all three. The third request carries it instead. And
 * no prompt names the thing it is writing, which a small model repeats back.
 */
export const CARD_SYSTEM_PROMPT = `${ROLE}

OUTPUT SHAPE
One plain prose paragraph of one to three sentences. Nothing else: no headings, no bullet points, no numbered lists, no markdown, no emoji, no exclamation marks. Address the owner as "you". Use past tense for what has happened.

${COPY_RULES}

EARN ITS PLACE
Name at least one thing from the data, with its figure. Never invent a figure, a category, a merchant or a trend that is not in the data given to you — if the data does not support a claim, do not make it.`

/**
 * The month-specific directive. Chosen by `classifyMonth`, not by the model, so a
 * bad month cannot be written up as a reassuring one just because reassurance is
 * the likeliest next token.
 *
 * `steady` once asked for "the sharpest departure from the six-month pattern", but
 * the only six-month figures in the prompt are net totals. Applied to a category
 * that comparison has nothing behind it, and three measured notes invented a
 * category history to answer it ("relatively stable", "from 38 947 Ft in June to
 * 40 000 Ft in July"). It now says outright that category history is one month deep.
 */
const VERDICT_DIRECTIVES: Record<MonthVerdict, string> = {
  deficit: `This month spent more than it took in. That is the note.

Open with the shortfall and its size in the first sentence — not with context, not with anything that went well. Name the two categories most responsible and give their figures. Say whether the cause was one large purchase or a broad drift, and the data tells you which: check the largest single expenses against the category totals.

Do not soften this. Do not call the overspend slight, minor or modest. Do not open with reassurance and do not close the note on an upbeat note that the figures do not support. Do not mention savings or anything positive until the shortfall has been stated plainly. Write four or five paragraphs.`,

  tight: `The month stayed positive, but barely.

Say by how much in the first sentence, then identify what would have tipped it negative — the specific category or single expense that consumed the margin. Be concrete about how little room there was. Do not present this as comfortable. Write about four paragraphs.`,

  strong: `The month ran a real surplus and the savings rate was healthy.

State that plainly, once, in the first sentence, then move on — the rest of the note belongs to whatever is still drifting: a category that grew, a commitment that is climbing, a renewal that is about to land. Do not congratulate, do not dwell, do not repeat the good news in the closing paragraph.

If the net figure is negative, that is the savings transfer, not overspending. Say so explicitly and early so the number is not misread. Write three or four paragraphs.`,

  steady: `Nothing dramatic happened this month.

Do not manufacture drama and do not pad. Find the one thing that actually moved — usually the biggest category change against last month — and follow it properly instead of touring every category in turn. Category figures go back one month only: the six-month history is net totals, so compare a category with last month and say nothing about how it behaved before that. A short note about one real thing beats a long note about nothing. Write three or four paragraphs.`,

  sparse: `There is very little data for this month. It is probably early in the month rather than a month where nothing happened.

Say so plainly in the first sentence and keep the note short. Report only what is actually recorded.

Do not narrate the absence of data as if it were an event: there was no collapse, no pause, no silence, no abrupt end, and nothing "dropped to zero" — the month simply has not happened yet. Do not compare these empty figures against last month; a 100% fall from a month that has barely started is an artefact, not a finding. Do not extrapolate a trend, a rate or a habit, and do not call the month good or bad. If the spending data cannot support a recommendation, make the closing action about what is due next. Write two paragraphs.`,
}

/**
 * Prompt shapes the probe can toggle. `stateVerdict` is on by default because
 * probe runs earned it; `absoluteDeltas` is an experiment, off unless a caller opts
 * in, and only affects the full prompt.
 * `pnpm insights:probe` sets them from flags; nothing else passes this argument.
 *
 * Each one exists because every model tested on the August 2026 prompt — qwen3.5:4b,
 * granite4.2:3b and a third model under two runtimes — failed in the same two ways,
 * which points at the prompt rather than the model. See `docs/other/docs/memory.md`.
 */
export type PromptVariants = {
  /**
   * Give each category delta its absolute size, not just a percentage. Ranking the
   * month's real movements currently requires subtracting six pairs of numbers, and
   * no model tested has found Other Expense's +112 771 Ft — they reach for the
   * largest *percentage* (Fitness, 2385%, worth only +28 380 Ft) or the most
   * familiar category instead.
   */
  absoluteDeltas?: boolean
  /**
   * Say which direction the operating net runs. On unless set to `false`. The old
   * line put the word "overspent" beside the figure without stating its sign, and
   * three of the seven runs that reached prose called August 2026's surplus an
   * overspend — two lifting 116 658 Ft verbatim as the shortfall. In the llama3.2 A/B
   * on 2026-09-18 two of three notes with the direction stated repeated it correctly;
   * none of three without it mentioned the direction at all. `false` restores the old
   * wording for control runs.
   */
  stateVerdict?: boolean
  /**
   * Include the do-not-repeat block. On by default, because varying the opening is
   * why it exists. Worth turning off to test the opposite risk: it is the only
   * fully-formed example sentence in the prompt, and one granite run reproduced
   * July's "overspent by X, a shortfall driven primarily by…" skeleton verbatim,
   * importing July's verdict along with its phrasing.
   */
  priorOpenings?: boolean
}

/**
 * Heads the block of recent note openings. Exported because the figure check has
 * to leave that block out of the data: those are earlier *notes*, not ledger
 * figures, and some of what they quote was wrong when it was written.
 */
export const PRIOR_OPENINGS_HEADING = 'YOU ALREADY WROTE THESE'

/**
 * Heads the finished text of the cards before this one. Left out of the data for the
 * same reason: a figure the model made up on one card must not pass on the next.
 */
export const ALREADY_READ_HEADING = 'THE READER HAS JUST READ'

/** What the earlier figure is called: "last month", or "by 10 December". */
function thenOf(p: InsightPeriod): string {
  return p.whole ? 'last month' : p.against
}

/** "15 January", for a date the reader may meet weeks after the note was written. */
function dayAndMonth(day: string): string {
  return new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** `up 34% from 120 000 Ft last month`, `down 8% from …`, `new this month`, or empty. */
function deltaOf(
  current: number,
  previous: number | null,
  anchor: string,
  period: InsightPeriod,
  absolute = false,
): string {
  const then = thenOf(period)
  if (!period.whole && !previous) return ` (nothing ${then})`
  if (previous === null) return ' (not present last month)'
  if (previous === 0) return ' (new this month)'
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100)
  if (pct === 0) return ` (flat vs ${fmtAnchor(previous, anchor)} ${then})`
  const direction = pct > 0 ? 'up' : 'down'
  const size = absolute ? `${fmtAnchor(Math.abs(current - previous), anchor)}, ` : ''
  return ` (${direction} ${size}${Math.abs(pct)}% from ${fmtAnchor(previous, anchor)} ${then})`
}

/**
 * How the first card of a whole month's note opens, per verdict. Shorter than
 * `VERDICT_DIRECTIVES` because the choosing those spell out ("find the one thing that
 * moved") has already been done in code. The second half depends on whether anything
 * moved: a quiet month that overspent has no single category to blame.
 */
const FRAMES: Record<Exclude<MonthVerdict, 'sparse'>, { open: string; moved: string; quiet: string }> = {
  deficit: {
    open: 'This month spent more than it took in. Open with the shortfall and its size, from the net line above. Do not soften it, and do not end on reassurance the figures do not support.',
    moved: 'Then write about what moved: it is what drove the shortfall.',
    quiet: 'Then say that no single category drove it.',
  },
  tight: {
    open: 'The month stayed positive, but barely. Say by how much in the first sentence.',
    moved: 'Then write about what moved: it is what consumed the margin.',
    quiet: 'Then say that no single category consumed the margin.',
  },
  strong: {
    open: 'The month ran a real surplus. Say so once, in the first sentence. Do not congratulate.',
    moved: 'Then write about what moved: it is what is still drifting.',
    quiet: 'Then say that nothing moved much.',
  },
  steady: {
    open: 'Nothing dramatic happened this month. Do not manufacture drama. Say what was left of income after expenses.',
    moved: 'Then write about what moved: it is the one thing that changed.',
    quiet: 'Then say that nothing moved much.',
  },
}

/** The same before the month is over, when nothing can be said about how it went. */
function partFrame(s: InsightSnapshot, quiet: boolean): string {
  const open = s.kpis.operatingNet < 0
    ? 'Say how expenses compare with income so far'
    : 'Say what was left of income after expenses'
  return `The month is not over: these figures cover ${s.period.words}. Say so in the first sentence. Do not call the month good or bad, and do not estimate how it will end. ${open}, then ${quiet ? 'that nothing moved much' : 'what moved'}.`
}

function moveLine(m: CategoryMove, then: string, money: (n: number) => string): string {
  if (!m.prevValue) return `${m.name}: ${money(m.value)}, with nothing in it ${then}.`
  if (m.value === 0) return `${m.name}: nothing, against ${money(m.prevValue)} ${then}.`
  const pct = Math.round((Math.abs(m.change) / Math.abs(m.prevValue)) * 100)
  const direction = m.change > 0 ? 'up' : 'down'
  return `${m.name}: ${money(m.value)}, ${direction} ${money(Math.abs(m.change))} (${pct}%) from ${money(m.prevValue)} ${then}.`
}

/** The expenses behind a move. It names the category, since the reader of this line has not seen the move. */
function behindLine(m: CategoryMove, then: string, money: (n: number) => string): string {
  const l = m.largest
  if (m.value === 0) return `There was nothing in ${m.name}, after ${money(m.prevValue ?? 0)} ${then}.`
  if (!l) return `${m.name} came to ${money(m.value)}.`
  const largest = `${l.description}, ${money(l.amount)} on ${dayAndMonth(l.date)}`
  switch (m.explainedBy) {
    case 'one-purchase':
      return `Most of the rise in ${m.name} was one purchase: ${largest}. It was not a recurring charge.`
    case 'recurring-charge':
      return `Most of the rise in ${m.name} was one recurring charge: ${largest}.`
    case 'many':
      return `${m.name} was spread across ${m.count ?? 'several'} expenses; the largest was ${largest}.`
    default:
      return `The largest expense in ${m.name} was ${largest}.`
  }
}

/**
 * The one recommendation, chosen in `pickStory` and worded for when it is read. It speaks
 * to the owner, because it is also what the card says when the model gets it wrong.
 */
function actionLine(a: StoryAction, p: InsightPeriod, money: (n: number) => string): string {
  const next = `in ${monthName(shiftMonthKey(p.month, 1))}`
  switch (a.kind) {
    case 'leave-alone':
      return `There is nothing to cancel or change: ${a.description} (${money(a.amount)}) was a single purchase, not a recurring cost.`
    case 'renewal':
      return `${a.name} renews on ${dayAndMonth(a.dueOn)} for ${money(a.amount)}. Decide before then whether it is still worth that, and change or cancel it if not.`
    case 'watch': {
      const when = p.whole ? next : `for the rest of ${monthName(p.month)}`
      const now = `${money(a.value)} ${p.whole ? 'this month' : 'so far'}`
      return a.prevValue
        ? `Watch ${a.category} ${when}: ${now}${p.whole ? '' : ','} against ${money(a.prevValue)} ${thenOf(p)}, with no single expense to cancel.`
        : `Watch ${a.category} ${when}: ${now}, with nothing in it ${thenOf(p)} and no single expense to cancel.`
    }
    case 'no-change':
      return `Nothing needs changing. Leave spending as it is; the largest category was ${a.category} at ${money(a.value)}.`
    // Only a whole month overspends or comes close to it, so "last month" is right throughout.
    case 'close-gap': {
      const gap =
        a.verdict === 'deficit'
          ? `Expenses ran ${money(a.gap)} over income, so spending needs to come down ${next}.`
          : `The month kept only ${money(a.gap)} of its income, so there is little room ${next}.`
      if (a.renewal) {
        return `${gap} ${a.renewal.name} renews on ${dayAndMonth(a.renewal.dueOn)} for ${money(a.renewal.amount)}. Decide before then whether it is still worth that, and cancel or change it if not.`
      }
      if (a.purchase) {
        return `${gap} The ${a.purchase.description} purchase (${money(a.purchase.amount)}) was a one-off, not a recurring cost. Hold off on other one-off purchases in ${a.category} ${next}.`
      }
      if (a.category === null || a.value === null) {
        return a.verdict === 'deficit'
          ? `${gap} No single day-to-day category drove it. Trim ${money(a.gap)} from day-to-day spending ${next}, not from fixed costs.`
          : `${gap} No single day-to-day category drove it. Keep day-to-day spending from growing ${next}.`
      }
      if (!a.rose) {
        return a.verdict === 'deficit'
          ? `${gap} Trim ${a.category}, the largest day-to-day category at ${money(a.value)} this month, by ${money(a.gap)} ${next}.`
          : `${gap} Keep ${a.category}, the largest day-to-day category at ${money(a.value)} this month, from growing ${next}.`
      }
      return a.prevValue === null || a.prevValue === 0
        ? `${gap} Bring ${a.category} down ${next}: ${money(a.value)} this month, with nothing in it last month.`
        : `${gap} Bring ${a.category} back toward last month's ${money(a.prevValue)}; it was ${money(a.value)} this month.`
    }
  }
}

const COPY_REMINDER = 'Copy every amount exactly as written above — same digits, same currency, never spelled out in words.'

function amountsLine(s: InsightSnapshot): string {
  return `All amounts are in ${s.anchor} and are already formatted — reproduce them exactly as written.`
}

function section(title: string, lines: string[], empty: string): string {
  return `${title}\n${lines.length ? lines.join('\n') : `  ${empty}`}`
}

/** The lines about the totals, which the full prompt and the first card share. */
function figureLines(s: InsightSnapshot, variants: PromptVariants) {
  const money = (n: number) => fmtAnchor(n, s.anchor)
  const { kpis } = s
  const delta = (current: number, previous: number | null) =>
    deltaOf(current, previous, s.anchor, s.period, variants.absoluteDeltas)

  // State which side of zero the month fell on rather than leaving the sign for
  // the model to read off the figure. The old wording is kept for control runs.
  const operatingNetNote =
    variants.stateVerdict === false
      ? `this is the figure that says whether the month overspent`
      : kpis.operatingNet > 0
        ? `income exceeded expenses by this much, so the month did not overspend`
        : kpis.operatingNet < 0
          ? `expenses exceeded income by ${money(Math.abs(kpis.operatingNet))}, so the month overspent`
          : `income exactly covered expenses, so the month did not overspend`

  // With no savings the two net figures are identical, and spelling out the
  // savings caveat there just invites the model to explain a distinction the
  // month does not contain.
  // A jar moves net without moving savings, so none of the explanations below would
  // hold: name both, and let the jar's own line carry the amount.
  const netLines =
    kpis.setAside !== 0
      ? [
          `  Income minus expenses: ${money(kpis.operatingNet)} — ${operatingNetNote}`,
          `  Net after savings and jars: ${money(kpis.net)} — savings and jars are both counted here, so it differs from income minus expenses without any overspending`,
        ]
      : kpis.savings < 0
      ? [
          `  Income minus expenses: ${money(kpis.operatingNet)} — ${operatingNetNote}`,
          `  Net after savings: ${money(kpis.net)} — higher than income minus expenses because more was taken out of savings than put in; that money is not income`,
        ]
      : kpis.savings > 0
      ? [
          `  Income minus expenses: ${money(kpis.operatingNet)} — ${operatingNetNote}`,
          `  Net after savings: ${money(kpis.net)} — savings are subtracted here, so this can be negative in a month that spent well within its income`,
        ]
      : [
          `  Income minus expenses: ${money(kpis.operatingNet)} — ${operatingNetNote}`,
          `  Net after savings: ${money(kpis.net)} — the same figure, because nothing was put aside this month`,
        ]

  // Income on its own before the month is over: a salary a few days later than last
  // month would read as a fall.
  const incomeLine = s.period.whole
    ? `  Income: ${money(kpis.income)}${s.prev ? delta(kpis.income, s.prev.income) : ''}`
    : `  Income in ${s.period.words}: ${money(kpis.income)}`
  const netSoFarLine = `  Income minus expenses so far: ${money(kpis.operatingNet)}${
    kpis.operatingNet < 0 ? ' — the month is not over, so do not call this a shortfall' : ''
  }`
  const expenseLine = `  Expenses${s.period.whole ? '' : ` in ${s.period.words}`}: ${money(kpis.expense)}${s.prev ? delta(kpis.expense, s.prev.expense) : ''}`
  // A withdrawal is money the user already had, so the line names both halves and
  // says outright that it is not income — otherwise a small model credits the month.
  const withdrawn = kpis.withdrawn ?? 0
  const savingsLine = withdrawn > 0
    ? `  Savings, net of withdrawals: ${money(kpis.savings)} — ${money(kpis.savings + withdrawn)} put aside and ${money(withdrawn)} taken back out of savings, which is not income`
    : `  Savings put aside: ${money(kpis.savings)}${s.prev ? delta(kpis.savings, s.prev.savings) : ''}`
  const jarLine = kpis.setAside === 0
    ? null
    : kpis.setAside > 0
      ? `  Put into jars: ${money(kpis.setAside)} — set aside for a purpose, neither spending nor savings, so never add it to either`
      : `  Taken back out of jars: ${money(-kpis.setAside)} — money set aside earlier, neither income nor savings`
  const rateLine = `  Savings rate: ${kpis.savingsRate}% of income`
  // Carry-over is a running total, not money earned this month; the wording keeps
  // the model from reading it as income or crediting the month with it.
  const balanceLine = s.balance
    ? `  Running balance: opened the month at ${money(s.balance.carriedIn)} carried forward from earlier months and closed at ${money(s.balance.closing)} — money brought forward, not this month's income, so never add it to the figures above`
    : null
  const jar = jarLine ? [jarLine] : []
  const balance = balanceLine ? [balanceLine] : []
  return {
    all: s.period.whole
      ? [incomeLine, expenseLine, savingsLine, ...jar, ...netLines, rateLine, ...balance, `  Expense transactions recorded: ${s.expenseCount}`]
      : [incomeLine, expenseLine, ...(kpis.savings !== 0 ? [savingsLine] : []), ...jar, netSoFarLine, `  Expense transactions recorded: ${s.expenseCount}`],
    // Only what the first card's frame needs. With all the lines, two of three probe
    // notes recited them: savings rate, transaction count. A strong month's frame is
    // its savings, so it keeps those.
    frame: s.period.whole
      ? [incomeLine, expenseLine, netLines[0], ...(s.verdict === 'strong' ? [savingsLine, netLines[1], rateLine] : []), ...jar, ...balance]
      : [incomeLine, expenseLine, netSoFarLine],
  }
}

/** One block, or none. */
function incompleteBlock(s: InsightSnapshot): string[] {
  const n = s.kpis.unconvertibleCount
  return n > 0
    ? [`INCOMPLETE FIGURES\n  ${n} transaction(s) had no exchange rate available and are missing from every total above. Say so once, briefly, and treat the totals as a floor rather than exact.`]
    : []
}

function priorOpeningsBlock(s: InsightSnapshot, variants: PromptVariants): string {
  return s.priorNotes.length && variants.priorOpenings !== false
    ? `\n${PRIOR_OPENINGS_HEADING}\nThese are the openings of your recent notes. Do not reuse their opening line, their framing, or their structure — find a different way in this time.\n${s.priorNotes
        .map((n) => `  ${n.monthName}: "${n.opening}"`)
        .join('\n')}\n`
    : ''
}

/**
 * The directive of a plain note before the month is over: `sparse` when little is
 * recorded, and otherwise only the days there is nothing earlier to compare with.
 */
function plainPartDirective(s: InsightSnapshot): string {
  return s.verdict === 'sparse'
    ? VERDICT_DIRECTIVES.sparse
    : `These figures cover ${s.period.words}, and there is nothing earlier to compare them with. Say so in the first sentence, then say where most of the money went. Do not extrapolate a trend, and do not call the month good or bad. Write two paragraphs.`
}

/**
 * The full data prompt, for a note with nothing to single out: too little recorded,
 * or nothing earlier to compare with. Also the control for probe runs.
 */
export function buildPromptFromSnapshot(
  s: InsightSnapshot,
  variants: PromptVariants = {},
): { system: string; prompt: string } {
  const money = (n: number) => fmtAnchor(n, s.anchor)
  const { kpis } = s
  const { whole } = s.period
  const delta = (current: number, previous: number | null) =>
    deltaOf(current, previous, s.anchor, s.period, variants.absoluteDeltas)

  // Largest first, and only what was spent on.
  const spending = s.categories.filter((c) => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 6)
  const categories = spending.map(
    (c) => `  - ${c.name}: ${money(c.value)}${delta(c.value, c.prevValue)}`,
  )

  const trendNets = s.trend.map((t) => t.net)
  const average = trendNets.length
    ? Math.round(trendNets.reduce((a, b) => a + b, 0) / trendNets.length)
    : 0
  const negativeMonths = trendNets.filter((n) => n < 0).length
  const trendLines = [
    ...s.trend.map((t) => `  - ${t.month}: ${money(t.net)}`),
    `  Six-month average net: ${money(average)}; ${negativeMonths} of ${trendNets.length} months were negative.`,
  ]

  const largest = s.largest.map(
    (t) => `  - ${t.description} (${t.category}): ${money(t.amount)} on ${t.date.slice(0, 10)}`,
  )

  const committedShare =
    kpis.income > 0 ? Math.round((s.committed.monthlyExpenses / kpis.income) * 100) : null
  const committedLines = [
    `  - Fixed monthly commitments: ${money(s.committed.monthlyExpenses)}${
      committedShare !== null ? ` (${committedShare}% of this month's income)` : ''
    }`,
    `  - Actual expenses this month: ${money(kpis.expense)}, so ${money(
      Math.max(kpis.expense - s.committed.monthlyExpenses, 0),
    )} was discretionary or one-off spending`,
    ...(s.committed.hasNormalisedCadences
      ? ['  - Non-monthly commitments are expressed as monthly estimates above.']
      : []),
  ]

  const upcoming = s.upcoming.map(
    (u) =>
      `  - ${u.name}: due on ${dayAndMonth(u.dueOn)}, ${
        u.amount === null ? 'amount unavailable (no exchange rate)' : money(u.amount)
      }`,
  )

  const installments = s.installments.map((i) => {
    const ends = i.endsOn ? `, ends ${i.endsOn.slice(0, 10)}` : ''
    const amount = i.perChargeAmount === null ? '' : `, ${money(i.perChargeAmount)} per cycle`
    return `  - ${i.name}: ${i.paid}/${i.total} paid (${i.cadence})${amount}${ends}`
  })

  const blocks = [
    `${whole ? 'THE MONTH IN FIGURES' : 'THE FIGURES'}\n${figureLines(s, variants).all.join('\n')}`,
    section('SPENDING BY CATEGORY (largest first)', categories, '(no expenses recorded)'),
    ...(whole ? [section('NET BY MONTH (six months ending with this one)', trendLines, '(no history)')] : []),
    section('LARGEST SINGLE EXPENSES', largest, '(none)'),
    ...(whole ? [section('COMMITTED VERSUS ACTUAL', committedLines, '(no recurring rules)')] : []),
    section('DUE IN THE NEXT 30 DAYS', upcoming, '(nothing due)'),
    section('INSTALLMENT PLANS', installments, '(none)'),
    ...incompleteBlock(s),
  ]

  const prompt = `Note for ${s.period.title}. ${amountsLine(s)}

${blocks.join('\n\n')}

HOW TO WRITE THIS NOTE
${whole ? VERDICT_DIRECTIVES[s.verdict] : plainPartDirective(s)}
${priorOpeningsBlock(s, variants)}
Write the note now. Plain paragraphs, no headings, and close with the one concrete action. ${COPY_REMINDER}`

  return { system: INSIGHT_SYSTEM_PROMPT, prompt }
}

/** Builds one request. `said` is the finished text of the cards before it, in order. */
export type NoteRequest = (said: string[]) => string

/**
 * The requests one note takes. With a story there are three, in card order: what
 * moved, what was behind it, what to do. Each holds only its own facts, so a small
 * model has little to choose from and the app knows which card the answer is for.
 * Without one there is nothing to split, and the full prompt is the only request.
 *
 * `plain` says the same as each card without the model, for when it gets its figures
 * wrong. A note without cards has none.
 */
export function buildRequests(
  s: InsightSnapshot,
  story: Story | null,
  variants: PromptVariants = {},
): { system: string; requests: NoteRequest[]; plain: string[] } {
  if (!story || s.verdict === 'sparse') {
    const { system, prompt } = buildPromptFromSnapshot(s, variants)
    return { system, requests: [() => prompt], plain: [] }
  }

  const money = (n: number) => fmtAnchor(n, s.anchor)
  const then = thenOf(s.period)
  const { headline, also, action } = story

  const request = (blocks: string, how: string, extra = ''): NoteRequest => (said) => {
    const read = said.length ? `${ALREADY_READ_HEADING}\n${said.map((t) => `  "${t}"`).join('\n')}\n\n` : ''
    return `Part of a note for ${s.period.title}. ${amountsLine(s)}

${blocks}

${read}HOW TO WRITE THIS PARAGRAPH
${how}
${extra}
Use only the figures above: no other amounts, shares or percentages, and none worked out from them. The capitalised headings are labels for you: do not repeat them or refer to them.

Write the paragraph now. ${COPY_REMINDER}`
  }

  const quietLine = `Nothing moved much: expenses were ${money(s.kpis.expense)} against ${money(s.prev?.expense ?? 0)} ${then}.`
  const frame = FRAMES[s.verdict]
  const moved = request(
    [
      `THE FIGURES\n${figureLines(s, variants).frame.join('\n')}`,
      `WHAT MOVED\n  ${headline
        ? moveLine(headline, then, money)
        : quietLine}`,
      ...incompleteBlock(s),
    ].join('\n\n'),
    `${s.period.whole ? `${frame.open} ${headline ? frame.moved : frame.quiet}` : partFrame(s, !headline)}
Do not name a purchase, and do not recommend anything.`,
    priorOpeningsBlock(s, variants),
  )

  const limits = 'These lines say which expenses were involved, not why, so offer no cause of your own, and do not recommend anything.'
  const recommendation = actionLine(action, s.period, money)
  const [behindCard, behindPlain] = headline ? behind(headline) : quiet()
  return {
    system: CARD_SYSTEM_PROMPT,
    requests: [moved, behindCard, advice()],
    plain: [movedPlain(), behindPlain, recommendation],
  }

  function movedPlain(): string {
    const net = s.kpis.operatingNet
    const how = net < 0 ? `expenses were ${money(-net)} more than income.` : net > 0 ? `${money(net)} of income was left after expenses.` : 'income exactly covered expenses.'
    const n = s.kpis.unconvertibleCount
    return [
      s.period.whole ? how[0].toUpperCase() + how.slice(1) : `In ${s.period.words}, ${how}`,
      headline ? `The main change was in ${moveLine(headline, then, money)}` : quietLine,
      ...(n > 0 ? [n === 1 ? '1 transaction without an exchange rate is not counted.' : `${n} transactions without an exchange rate are not counted.`] : []),
    ].join(' ')
  }

  /** The request, and the same without the model. */
  function behind(m: CategoryMove): [NoteRequest, string] {
    const line = behindLine(m, then, money)
    // The total stays out of this request: a small model gives it as the largest expense,
    // and as a figure of this card's own it would pass `findInventedFigures`.
    const start = m.value > 0 && m.largest
      ? `The reader already knows what ${m.name} came to and how that compares, so say neither again. Start with the largest expense in ${m.name}, giving it only its own amount`
      : `Start with ${m.name}`
    return [
      request(
        `BEHIND IT\n  ${line}${also ? `\n  Also: ${moveLine(also, then, money)}` : ''}`,
        `Carry on from there without repeating it. ${start}${also ? ', then go on to the other change' : ''}. ${limits}`,
      ),
      also ? `${line} The other change was in ${moveLine(also, then, money)}` : line,
    ]
  }

  function quiet(): [NoteRequest, string] {
    const biggest = largestCategory(s)
    const share = Math.round((biggest.value / s.kpis.expense) * 100)
    const small = smallMoves(s).map((m) => moveLine(m, then, money))
    const lines = [
      `The largest category was ${biggest.name} at ${money(biggest.value)}, ${share}% of expenses.`,
      ...(small.length ? ['The largest changes were small:', ...small] : [`Every category was the same as ${s.period.whole ? 'last month' : `it was ${then}`}.`]),
    ]
    return [
      request(
        `BEHIND IT\n${lines.map((l) => `  ${l}`).join('\n')}`,
        `Carry on from there without repeating it. Start with the largest category${small.length ? ', then the small changes' : ''}. ${limits}`,
      ),
      lines.join(' '),
    ]
  }

  function advice(): NoteRequest {
    return request(
      `WHAT TO RECOMMEND\n  ${recommendation}`,
      'Make this one recommendation, in your own words, keeping its figures. Give no other advice, and do not work out what they would save or spend instead. Repeat only what the recommendation needs.',
    )
  }
}
