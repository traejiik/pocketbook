import { beforeEach, describe, expect, it, vi } from 'vitest'

const deleteMany = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { notification: { deleteMany } } }))

import { POST } from '@/app/api/bell/cleanup/route'
import { JOB_IDS, latestDueOccurrence } from '@/lib/operations/schedule'
import { createJobHandlers } from '@/runtime/scheduler'

const call = (token?: string) => POST(new Request('http://local/api/bell/cleanup', {
  method: 'POST', headers: token ? { 'x-internal-job-token': token } : {},
}))

describe('the daily clean-up', () => {
  beforeEach(() => {
    vi.stubEnv('PB_INTERNAL_JOB_TOKEN', 'boot-token')
    deleteMany.mockReset().mockResolvedValue({ count: 3 })
  })

  it('refuses anyone but the scheduler', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('wrong')).status).toBe(401)
    vi.stubEnv('PB_INTERNAL_JOB_TOKEN', '')
    expect((await call('')).status).toBe(401)
    expect(deleteMany).not.toHaveBeenCalled()
  })

  it('deletes what is more than 90 days old', async () => {
    vi.useFakeTimers({ now: new Date('2027-04-02T03:12:00Z') })
    const response = await call('boot-token')
    vi.useRealTimers()
    expect(await response.json()).toEqual({ deleted: 3 })
    expect(deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: new Date('2027-01-02T03:12:00Z') } } })
  })

  it('runs at 03:12 UTC, before the insights, which can take half an hour', () => {
    expect(JOB_IDS).toEqual(['backup', 'fx-sync', 'recurring-sync', 'bell-cleanup', 'monthly-insight'])
    expect(latestDueOccurrence('bell-cleanup', new Date('2027-01-02T03:12:00Z')).scheduledFor).toBe('2027-01-02T03:12:00.000Z')
  })

  it.each([[3, '3 old notifications deleted'], [1, '1 old notification deleted'], [0, '0 old notifications deleted']])('reports %i', async (deleted, summary) => {
    const fetchImpl = vi.fn().mockResolvedValue(Response.json({ deleted }))
    await expect(createJobHandlers({ token: 't', fetchImpl })['bell-cleanup']()).resolves.toEqual({ status: 'success', summary })
    expect(fetchImpl.mock.calls[0][0]).toBe('http://127.0.0.1:3000/api/bell/cleanup')
  })
})
