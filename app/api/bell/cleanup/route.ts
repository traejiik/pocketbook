import { KEEP_DAYS } from '@/lib/bell/types'
import { logger } from '@/lib/logger'
import { prisma } from '@/lib/prisma'

const log = logger('bell')

export const dynamic = 'force-dynamic'

/** Once a day, from the scheduler: what the bell has kept long enough goes. */
export async function POST(request: Request) {
  const secret = request.headers.get('x-internal-job-token')
  const expected = process.env.PB_INTERNAL_JOB_TOKEN

  if (!expected || secret !== expected) {
    log.warn('clean-up refused', { reason: expected ? 'bad token' : 'no job token configured' })
    return Response.json({ error: 'Unauthorised' }, { status: 401 })
  }

  const timer = log.start('notification clean-up', { source: 'scheduled' })
  const { count } = await prisma.notification.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000) } },
  })
  timer.ok({ deleted: count })
  return Response.json({ deleted: count })
}
