import { lastCheckIn, notesPerMonthOf } from '@/lib/checkpoints'
import { prisma } from '@/lib/prisma'
import { generateAndSaveInsight } from '@/lib/insights/generation'
import { periodFor } from '@/lib/insights/period'
import { sendInstanceNotification } from '@/lib/notifications/instance'
import { logger } from '@/lib/logger'

const log = logger('insights')

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const secret = request.headers.get('x-internal-job-token')
  const expected = process.env.PB_INTERNAL_JOB_TOKEN

  if (!expected || secret !== expected) {
    log.warn('scheduled insight refused', { reason: expected ? 'bad token' : 'no job token configured' })
    return Response.json({ error: 'Unauthorised' }, { status: 401 })
  }

  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } })
  const skip = (fields: Record<string, unknown>) => {
    log.info('scheduled insight skipped', fields)
    return Response.json({ generated: false, skipped: true })
  }
  if (!settings) return skip({ reason: 'settings row missing' })

  // The scheduler runs this on every setting's mornings and catches up when the server
  // was off, so what to write is the newest check-in day that is over, not yesterday.
  const today = new Date().toISOString().slice(0, 10)
  const coversTo = lastCheckIn(today, notesPerMonthOf(settings.insightsPerMonth))
  if (!coversTo) return skip({ reason: 'scheduled insights are off' })

  // Skip only when a note for that day was written once the day was over, which also
  // makes a retry safe. One written during it is missing the rest, so it is replaced.
  const day = new Date(`${coversTo}T00:00:00Z`)
  const dayOver = day.getTime() + 24 * 60 * 60 * 1000
  const existing = await prisma.aiInsight.findUnique({ where: { coversTo: day } })
  if (existing && existing.generatedAt.getTime() >= dayOver) {
    return skip({ coversTo, reason: 'already written', generatedAt: existing.generatedAt })
  }

  const insight = await generateAndSaveInsight({
    coversTo,
    ollamaUrl: settings.ollamaUrl,
    ollamaModel: settings.ollamaModel,
  })

  await sendInstanceNotification({
    type: 'monthlyInsightReady',
    period: periodFor(coversTo).title,
    model: settings.ollamaModel,
  })

  log.info('scheduled insight generated', { coversTo, id: insight.id })
  return Response.json({ generated: true, id: insight.id, coversTo })
}
