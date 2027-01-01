import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findSettings: vi.fn(),
  findInsight: vi.fn(),
  generate: vi.fn(),
  notify: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    appSettings: { findUnique: mocks.findSettings },
    aiInsight: { findUnique: mocks.findInsight },
  },
}))
vi.mock('@/lib/notifications/instance', () => ({ sendInstanceNotification: mocks.notify }))
vi.mock('@/lib/insights/generation', () => ({
  generateAndSaveInsight: mocks.generate,
}))

const day = (iso: string) => new Date(`${iso}T00:00:00Z`)

describe('POST /api/insights/monthly', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.PB_INTERNAL_JOB_TOKEN = 'test-secret'
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-11T03:15:00Z'))
    vi.resetModules()
    mocks.findInsight.mockResolvedValue(null)
    mocks.findSettings.mockResolvedValue({ insightsPerMonth: 3, ollamaUrl: 'http://ollama:11434', ollamaModel: 'm' })
    mocks.generate.mockResolvedValue({ id: 'new-insight-id' })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function request(secret?: string) {
    const { POST } = await import('@/app/api/insights/monthly/route')
    return POST(new Request('http://local/api/insights/monthly', {
      method: 'POST',
      headers: secret ? { 'x-internal-job-token': secret } : {},
    }))
  }

  it('returns 401 for a wrong secret', async () => {
    expect((await request('wrong')).status).toBe(401)
    expect(mocks.generate).not.toHaveBeenCalled()
  })

  it.each([
    ['its own morning', 3, '2027-01-11T03:15:00Z', null, '2027-01-10'],
    ['days late, after the server was off', 3, '2027-01-16T09:00:00Z', null, '2027-01-10'],
    ["another setting's morning", 3, '2027-01-15T03:15:00Z', '2027-01-11T03:17:00Z', null],
    ['a note written before the day was over', 3, '2027-01-11T03:15:00Z', '2027-01-10T18:00:00Z', '2027-01-10'],
    ['the 1st', 3, '2027-02-01T03:15:00Z', null, '2027-01-31'],
    ['one a month, in the middle of one', 1, '2027-01-11T03:15:00Z', '2027-01-01T03:17:00Z', null],
    ['four a month', 4, '2027-01-22T03:15:00Z', null, '2027-01-21'],
    ['off', 0, '2027-01-11T03:15:00Z', null, null],
  ])('%s', async (_name, insightsPerMonth, now, generatedAt, writes) => {
    vi.setSystemTime(new Date(now))
    mocks.findSettings.mockResolvedValue({ insightsPerMonth, ollamaUrl: 'http://ollama:11434', ollamaModel: 'm' })
    mocks.findInsight.mockResolvedValue(generatedAt && { id: 'n', generatedAt: new Date(generatedAt) })
    const body = await (await request('test-secret')).json()
    if (!writes) {
      expect(body).toEqual({ generated: false, skipped: true })
      expect(mocks.generate).not.toHaveBeenCalled()
      return
    }
    expect(body).toEqual({ generated: true, id: 'new-insight-id', coversTo: writes })
    expect(mocks.findInsight).toHaveBeenCalledWith({ where: { coversTo: day(writes) } })
    expect(mocks.generate).toHaveBeenCalledWith({ coversTo: writes, ollamaUrl: 'http://ollama:11434', ollamaModel: 'm' })
    expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'monthlyInsightReady', model: 'm' }))
  })

  it('names the days in the message', async () => {
    await request('test-secret')
    expect(mocks.notify).toHaveBeenCalledWith({ type: 'monthlyInsightReady', period: '1–10 January 2027', model: 'm' })
  })
})
