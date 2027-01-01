export const dynamic = 'force-dynamic'

import { InsightsView } from '@/components/insights/InsightsView'
import { getLatestTransactionMonth } from '@/lib/aggregations'
import { notesPerMonthOf } from '@/lib/checkpoints'
import { todayIso } from '@/lib/format'
import { readFacts } from '@/lib/insights/facts'
import type { InsightNote } from '@/lib/insights/view'
import { prisma } from '@/lib/prisma'

/** Four years of four notes a month. */
const NOTES = 200

export default async function InsightsPage() {
  const [settings, rows, categories, first, latestDataMonth] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { insightsPerMonth: true, ollamaModel: true } }),
    prisma.aiInsight.findMany({
      orderBy: { coversTo: 'desc' },
      take: NOTES,
      select: { id: true, monthCovered: true, coversTo: true, content: true, facts: true, feedback: true },
    }),
    prisma.category.findMany({ select: { id: true, color: true } }),
    prisma.transaction.findFirst({ orderBy: { date: 'asc' }, select: { date: true } }),
    getLatestTransactionMonth(),
  ])

  const notes = rows.map((n): InsightNote => ({
    id: n.id,
    month: n.monthCovered,
    coversTo: n.coversTo.toISOString().slice(0, 10),
    content: n.content,
    facts: readFacts(n.facts),
    feedback: n.feedback === 'helpful' || n.feedback === 'not-useful' ? n.feedback : null,
  }))

  return (
    <InsightsView
      notes={notes}
      colors={Object.fromEntries(categories.map((c) => [c.id, c.color]))}
      firstMonth={first?.date.toISOString().slice(0, 7) ?? null}
      latestDataMonth={latestDataMonth}
      // The day Regenerate writes up to, so both read the same clock.
      today={todayIso()}
      perMonth={notesPerMonthOf(settings?.insightsPerMonth)}
      model={settings?.ollamaModel ?? 'llama3.1:8b'}
    />
  )
}
