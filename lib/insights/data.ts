import { prisma } from '../prisma'
import { toAnchor } from '../fx'
import { cadenceLabel } from '../recurring/cadence'
import {
  getAnchorCurrency,
  getKpisBetween,
  getExpensesByCategoryBetween,
  getExpenseHighlightsBetween,
  getMonthTrend,
  getUpcomingRenewals,
  getRecurringRules,
  getRecurringBudgetSummary,
  getOpeningBalance,
  getBalanceMonthNet,
  type RecurringBudgetSummary,
} from '../aggregations'
import { periodFor, type InsightPeriod } from './period'

/**
 * How the month went, decided in TypeScript rather than left to the model to
 * notice. A small model handed a table of numbers reaches for reassuring prose by
 * default, so the tone is picked here and the matching directive is injected into
 * the prompt (see `lib/insights/prompt.ts`).
 */
export type MonthVerdict = 'sparse' | 'deficit' | 'tight' | 'strong' | 'steady'

export type InsightKpis = {
  income: number
  expense: number
  /** Net saving: put aside minus withdrawn. Negative when more came out than went in. */
  savings: number
  /** Taken back out of savings this month. Never income. */
  withdrawn: number
  /** Net movement into jars: savings categories left out of total savings. Not saving, but off `net`. */
  setAside: number
  /** income − expense − savings − setAside. What the dashboard shows. */
  net: number
  /** income − expense. Excludes savings and jars, so this is the one that says whether the
   *  month actually overspent. */
  operatingNet: number
  savingsRate: number
  unconvertibleCount: number
}

export type InsightSnapshot = {
  /** What the note covers and what it is compared with. Every `prev` below is for `period.prev`. */
  period: InsightPeriod
  anchor: string
  kpis: InsightKpis
  prev: { income: number; expense: number; savings: number; operatingNet: number } | null
  /** By the larger of the two values, so one that fell to nothing is still here with a `value` of 0. */
  categories: {
    id: string
    name: string
    value: number
    prevValue: number | null
    /** Expenses in `period.prev`. */
    prevCount: number
    /** Expenses in the whole month before, which tells a late bill from a new kind of spending. */
    prevMonthCount: number
  }[]
  /** The six months up to this one. Empty before the month is over, when the last of them is not a month. */
  trend: { month: string; net: number }[]
  largest: { description: string; category: string; amount: number; date: string }[]
  /** Per category this month: expense count and the single largest expense. */
  categoryDetail: {
    category: string
    count: number
    largest: { description: string; amount: number; date: string; recurring: boolean }
  }[]
  expenseCount: number
  /** Due after the last day covered; `daysAway` counts from it. `dueOn` is `YYYY-MM-DD`. */
  upcoming: { name: string; category: string; daysAway: number; dueOn: string; amount: number | null }[]
  installments: { name: string; paid: number; total: number; endsOn: string | null; cadence: string; perChargeAmount: number | null }[]
  committed: RecurringBudgetSummary
  priorNotes: { monthName: string; opening: string }[]
  /**
   * Month-to-month carry-over: what the month opened with and where it closed
   * (`carriedIn + kpis.net`). Absent/null when the Settings starting balance has
   * no FX path — no line beats a wrong one — and before the month is over, which
   * has no close yet. Optional so fixtures predating the
   * carry-over keep rendering their prompts unchanged.
   */
  balance?: { carriedIn: number; closing: number } | null
  verdict: MonthVerdict
}

export function monthNameOf(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * Order matters. `deficit` keys off `operatingNet` (income − expense) rather than
 * `net`, because `net` subtracts savings too: a month that moved a large sum into
 * savings shows a negative net while having spent well within its income. Those
 * two situations want opposite openings, and the old prompt could not tell them
 * apart because it only ever saw `net`.
 *
 * Before the month is over there is no verdict to give: most bills can fall before
 * the salary does, so expenses over income say nothing yet. Such a note is either
 * `sparse` or an ordinary `steady` one about what moved.
 */
export function classifyMonth(input: {
  kpis: { income: number; expense: number; savings: number }
  expenseCount: number
  whole: boolean
}): MonthVerdict {
  const { income, expense, savings } = input.kpis
  const operatingNet = income - expense

  if (!input.whole) return input.expenseCount < 3 ? 'sparse' : 'steady'

  if (input.expenseCount < 5 || income <= 0) return 'sparse'
  if (operatingNet < 0) return 'deficit'
  if (operatingNet / income < 0.1) return 'tight'
  if (savings / income >= 0.2) return 'strong'
  return 'steady'
}

/** First sentence of a saved note, for the do-not-repeat block. */
function openingOf(content: string): string {
  const firstPara = content.split('\n\n')[0]?.trim() ?? ''
  const sentence = firstPara.split(/(?<=[.?])\s/)[0] ?? firstPara
  return sentence.length > 140 ? `${sentence.slice(0, 137)}…` : sentence
}

const DAY_MS = 86_400_000

/** Eight categories are enough to hold the month's moves without touring every one. */
const MAX_CATEGORIES = 8

/** Everything a note up to and including `coversTo` (`YYYY-MM-DD`) may draw on. */
export async function collectInsightSnapshot(coversTo: string): Promise<InsightSnapshot> {
  const period = periodFor(coversTo)
  const { month, whole, cur, prev: before } = period
  const monthBefore = { start: before.start, end: cur.start }

  const [
    anchor,
    rawKpis,
    prevKpis,
    categories,
    prevCategories,
    trend,
    highlights,
    prevHighlights,
    prevMonthHighlights,
    upcomingRaw,
    rules,
    committed,
    priorRows,
    openingBalance,
    balanceNet,
  ] = await Promise.all([
    getAnchorCurrency(),
    getKpisBetween(cur.start, cur.end),
    getKpisBetween(before.start, before.end),
    getExpensesByCategoryBetween(cur.start, cur.end),
    getExpensesByCategoryBetween(before.start, before.end),
    whole ? getMonthTrend(month, 6) : [],
    getExpenseHighlightsBetween(cur.start, cur.end, 3),
    getExpenseHighlightsBetween(before.start, before.end, 3),
    getExpenseHighlightsBetween(monthBefore.start, monthBefore.end, 3),
    getUpcomingRenewals(30),
    getRecurringRules(),
    getRecurringBudgetSummary(),
    // Not routed through `unstable_cache`, for the same reason the other AI-insight
    // reads are not: a `take: 3` lookup costs less than the incremental cache does.
    // One from each of the three months before, its last. None from this month: they
    // are only there to vary the opening, and figures from ten days ago beside
    // today's would invite mix-ups.
    prisma.aiInsight.findMany({
      where: { monthCovered: { lt: month } },
      distinct: ['monthCovered'],
      orderBy: [{ monthCovered: 'desc' }, { generatedAt: 'desc' }],
      take: 3,
      select: { monthCovered: true, content: true },
    }),
    whole ? getOpeningBalance(month) : { opening: null },
    whole ? getBalanceMonthNet(month) : 0,
  ])

  const kpis: InsightKpis = {
    income: Math.round(rawKpis.income),
    expense: Math.round(rawKpis.expense),
    savings: Math.round(rawKpis.savings),
    withdrawn: Math.round(rawKpis.withdrawn),
    setAside: Math.round(rawKpis.setAside),
    net: Math.round(rawKpis.net),
    operatingNet: Math.round(rawKpis.income - rawKpis.expense),
    savingsRate: rawKpis.income > 0 ? Math.round((rawKpis.savings / rawKpis.income) * 100) : 0,
    unconvertibleCount: rawKpis.unconvertibleCount,
  }

  // A month with no rows at all reads as a real zero month rather than a missing
  // baseline, so `prev` is only null when the prior month is genuinely empty.
  const prevHasData = prevKpis.income !== 0 || prevKpis.expense !== 0 || prevKpis.savings !== 0 || prevKpis.setAside !== 0
  const prev = prevHasData
    ? {
        income: Math.round(prevKpis.income),
        expense: Math.round(prevKpis.expense),
        savings: Math.round(prevKpis.savings),
        operatingNet: Math.round(prevKpis.income - prevKpis.expense),
      }
    : null

  const countIn = (h: { byCategory: { category: string; count: number }[] }, name: string) =>
    h.byCategory.find((c) => c.category === name)?.count ?? 0
  const spentNow = new Map(categories.map((c) => [c.categoryId, c]))
  const spentBefore = new Map(prevCategories.map((c) => [c.categoryId, c]))
  const spending = [...new Set([...spentNow.keys(), ...spentBefore.keys()])]
    .map((id) => {
      const now = spentNow.get(id)
      const then = spentBefore.get(id)
      const name = (now ?? then)!.name
      return {
        id,
        name,
        value: now?.value ?? 0,
        prevValue: then?.value ?? null,
        prevCount: countIn(prevHighlights, then?.name ?? name),
        prevMonthCount: countIn(prevMonthHighlights, then?.name ?? name),
      }
    })
    .sort((a, b) => Math.max(b.value, b.prevValue ?? 0) - Math.max(a.value, a.prevValue ?? 0))
    .slice(0, MAX_CATEGORIES)

  const installmentRules = rules.filter(
    (r) => r.installmentTotal != null && r.installmentPaid != null,
  )
  const installments = await Promise.all(
    installmentRules.map(async (r) => ({
      name: r.name,
      paid: r.installmentPaid as number,
      total: r.installmentTotal as number,
      endsOn: r.installmentEndsOn ? r.installmentEndsOn.toISOString() : null,
      cadence: cadenceLabel(r),
      // Live conversion — recurring rules carry no frozen rate (AGENTS.md §9).
      perChargeAmount: await toAnchor(
        Math.abs(Number(r.amount)),
        r.currency as 'HUF' | 'USD' | 'EUR' | 'GBP',
      ),
    })),
  )

  const snapshot: Omit<InsightSnapshot, 'verdict'> = {
    period,
    anchor,
    kpis,
    prev,
    categories: spending,
    trend,
    largest: highlights.largest,
    categoryDetail: highlights.byCategory,
    expenseCount: highlights.expenseCount,
    // Counted from the last day covered, not from today: a past month written again
    // later has nothing to say about what renews this week.
    upcoming: upcomingRaw
      .map((u) => ({
        name: u.rule.name,
        category: u.rule.category.name,
        daysAway: Math.round((u.rule.nextDue.getTime() - Date.parse(coversTo)) / DAY_MS),
        dueOn: u.rule.nextDue.toISOString().slice(0, 10),
        // Stays null when no FX path exists. The old prompt coerced this to 0 and
        // told the model the renewal was free.
        amount: u.hufEquivalent,
      }))
      .filter((u) => u.daysAway >= 0 && u.daysAway <= 30)
      .slice(0, 5),
    installments,
    committed,
    priorNotes: priorRows.map((r) => ({
      monthName: monthNameOf(r.monthCovered),
      opening: openingOf(r.content),
    })),
    balance:
      openingBalance.opening === null
        ? null
        : {
            carriedIn: Math.round(openingBalance.opening),
            closing: Math.round(openingBalance.opening + balanceNet),
          },
  }

  return { ...snapshot, verdict: classifyMonth({ kpis, expenseCount: snapshot.expenseCount, whole }) }
}
