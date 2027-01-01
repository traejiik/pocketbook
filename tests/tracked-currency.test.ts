import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.fn()
const findRate = vi.fn()
const createRate = vi.fn()
const fetchMock = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    appSettings: { findUnique: async () => ({ anchorCurrency: 'HUF' }) },
    exchangeRate: { findUnique: findRate, create: createRate },
  },
}))

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('addTrackedCurrency', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    findRate.mockResolvedValue(null)
    fetchMock.mockImplementation(async () => answer(200, { rate: 395.07 }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('rejects unauthenticated callers before fetching or writing', async () => {
    authMock.mockResolvedValue(null)
    const { addTrackedCurrency } = await import('@/server-actions/settings')
    await expect(addTrackedCurrency('CHF')).rejects.toThrow('Unauthorised')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(createRate).not.toHaveBeenCalled()
  })

  it('stores the fetched rate and keeps it on automatic updates', async () => {
    const { addTrackedCurrency } = await import('@/server-actions/settings')
    expect(await addTrackedCurrency('CHF')).toEqual({ ok: true })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/CHF\/HUF$/)
    expect(createRate).toHaveBeenCalledWith({
      data: { fromCurrency: 'CHF', toCurrency: 'HUF', rate: 395.07, mode: 'AUTO', provider: 'frankfurter.dev' },
    })
  })

  it.each([
    ['a code the service does not know', async () => answer(422, { message: 'invalid currency' }), /no exchange rate/i],
    ['a service that cannot be reached', async () => { throw new TypeError('fetch failed') }, /try again/i],
    ['a service that is failing', async () => answer(503, {}), /try again/i],
  ])('adds nothing for %s', async (_label, respond, message) => {
    fetchMock.mockImplementation(respond)
    const { addTrackedCurrency } = await import('@/server-actions/settings')
    expect(await addTrackedCurrency('XXQ')).toEqual({ error: expect.stringMatching(message) })
    expect(createRate).not.toHaveBeenCalled()
  })

  it.each([
    ['CHFX', /3-letter/],
    ['HUF', /main currency/],
  ])('refuses %s without asking the service', async (code, message) => {
    const { addTrackedCurrency } = await import('@/server-actions/settings')
    expect(await addTrackedCurrency(code)).toEqual({ error: expect.stringMatching(message) })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('leaves a currency that is already tracked alone', async () => {
    findRate.mockResolvedValue({ id: 'r1' })
    const { addTrackedCurrency } = await import('@/server-actions/settings')
    expect(await addTrackedCurrency('EUR')).toEqual({ error: expect.stringMatching(/already/) })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(createRate).not.toHaveBeenCalled()
  })
})
