import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prepare: vi.fn(),
  write: vi.fn(),
  save: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ auth: mocks.auth }))
vi.mock('@/lib/prisma', () => ({
  prisma: { appSettings: { findUnique: async () => ({ ollamaUrl: 'http://ollama:11434', ollamaModel: 'm' }) } },
}))
vi.mock('@/lib/insights/generation', () => ({ prepareInsight: mocks.prepare, writeNote: mocks.write, saveInsight: mocks.save }))

import { GET } from '@/app/api/insights/stream/route'

const get = (month?: string) => GET(new Request(`http://local/api/insights/stream${month ? `?month=${month}` : ''}`))

async function events(month?: string) {
  const text = await (await get(month)).text()
  return text.trim().split('\n\n').map((e) => JSON.parse(e.replace(/^data: /, '')))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: new Date(2027, 0, 15, 12), toFake: ['Date'] })
  mocks.auth.mockResolvedValue({ user: { id: 'u' } })
  mocks.prepare.mockImplementation(async (coversTo: string) => ({ period: { coversTo }, facts: { v: 1 } }))
  mocks.write.mockImplementation(async (_p, _o, emit) => {
    emit({ card: 0 })
    emit({ delta: 'A.' })
    return ['A.']
  })
  mocks.save.mockResolvedValue({ id: 'n1', content: 'A.' })
})

afterEach(() => vi.useRealTimers())

describe('GET /api/insights/stream', () => {
  it('sends the facts before the first word, then the saved note', async () => {
    expect(await events('2027-01')).toEqual([
      { start: { coversTo: '2027-01-15', facts: { v: 1 } } },
      { card: 0 },
      { delta: 'A.' },
      { saved: { id: 'n1', content: 'A.' } },
    ])
  })

  it('covers this month up to today without being told', async () => {
    await events()
    expect(mocks.prepare).toHaveBeenCalledWith('2027-01-15')
  })

  it('writes the whole of a past month', async () => {
    await events('2026-12')
    expect(mocks.prepare).toHaveBeenCalledWith('2026-12-31')
  })

  it('refuses a later month, and anyone signed out', async () => {
    expect((await get('2027-02')).status).toBe(400)
    mocks.auth.mockResolvedValue(null)
    expect((await get('2027-01')).status).toBe(401)
    expect(mocks.prepare).not.toHaveBeenCalled()
  })

  it('finishes and saves a note after the page is closed', async () => {
    mocks.write.mockImplementation(async (_p, _o, emit) => {
      for (const delta of ['A', ' ', 'B.']) {
        await new Promise((r) => setTimeout(r, 5))
        emit({ delta })
      }
      return ['A B.']
    })
    const reader = (await get('2027-01')).body!.getReader()
    await reader.read()
    await reader.cancel()
    await vi.waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.anything(), ['A B.'], 'm'))
  })

  it('reports a failure and saves nothing', async () => {
    mocks.write.mockRejectedValue(new Error('Ollama: 500'))
    expect((await events('2027-01')).at(-1)).toEqual({ error: 'Ollama: 500' })
    expect(mocks.save).not.toHaveBeenCalled()
  })
})
