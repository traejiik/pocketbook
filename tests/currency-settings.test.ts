import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Row = { fromCurrency: string; toCurrency: string; rate: number; mode: 'AUTO' | 'MANUAL'; provider: string | null; updatedAt: Date }
type Write = [string, Record<string, unknown>]

let rows: Row[]
let anchor: string
let writes: Write[]
let used: string[]
const authMock = vi.fn()
const fetchMock = vi.fn()
const op = (name: string) => (args: Record<string, unknown>) => { writes.push([name, args]); return { count: 1 } }

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => {
  const prisma = {
    appSettings: { findUnique: async () => ({ anchorCurrency: anchor }), update: op('settings') },
    exchangeRate: { findMany: async () => rows, upsert: op('rate'), deleteMany: op('remove') },
    transaction: { findMany: async () => used.map((currency) => ({ currency })), updateMany: op('lock') },
    // Nothing is written until the whole list is handed over, as in the database.
    $transaction: async (list: unknown[]) => list,
  }
  return { prisma }
})

const r = (fromCurrency: string, toCurrency: string, rate: number, mode: Row['mode'] = 'AUTO'): Row =>
  ({ fromCurrency, toCurrency, rate, mode, provider: null, updatedAt: new Date('2027-01-01T03:00:00Z') })
const of = (name: string) => writes.filter(([n]) => n === name).map(([, args]) => args)
const actions = () => import('@/server-actions/settings')

beforeEach(() => {
  rows = [r('USD', 'HUF', 358), r('HUF', 'USD', 0.0028), r('EUR', 'HUF', 396), r('HUF', 'EUR', 0.0025)]
  anchor = 'HUF'
  writes = []
  used = ['HUF', 'EUR']
  fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ rate: 0.0021 }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  authMock.mockResolvedValue({ user: { id: 'u1' } })
})
afterEach(() => vi.unstubAllGlobals())

describe('switching the main currency', () => {
  it('converts everything and sets the currency together, with a rate of its own for each', async () => {
    const { setAnchorCurrency } = await actions()
    expect(await setAnchorCurrency('USD')).toEqual({ ok: true })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(of('rate')).toEqual([expect.objectContaining({
      where: { fromCurrency_toCurrency: { fromCurrency: 'EUR', toCurrency: 'USD' } },
      create: expect.objectContaining({ rate: expect.closeTo(396 * 0.0028), mode: 'AUTO' }),
    })])
    expect(of('lock')).toEqual([
      { where: { currency: 'HUF' }, data: { fxRate: 0.0028, fxAnchor: 'USD' } },
      { where: { currency: 'EUR' }, data: { fxRate: expect.closeTo(396 * 0.0028), fxAnchor: 'USD' } },
    ])
    expect(of('settings')).toEqual([{ where: { id: 'singleton' }, data: { anchorCurrency: 'USD' } }])
  })

  it('fetches a rate first for a currency that is not tracked', async () => {
    const { setAnchorCurrency } = await actions()
    expect(await setAnchorCurrency('GBP')).toEqual({ ok: true })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/HUF\/GBP$/)
    expect(of('lock')[0]).toEqual({ where: { currency: 'HUF' }, data: { fxRate: 0.0021, fxAnchor: 'GBP' } })
  })

  it('changes nothing when that rate cannot be had', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const { setAnchorCurrency } = await actions()
    expect(await setAnchorCurrency('GBP')).toEqual({ error: expect.stringMatching(/Nothing has changed/) })
    expect(writes).toEqual([])
  })

  it('turns the only stored direction round before asking anyone', async () => {
    rows = [r('GBP', 'HUF', 400, 'MANUAL')]
    const { setAnchorCurrency } = await actions()
    expect(await setAnchorCurrency('GBP')).toEqual({ ok: true })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(of('rate')[0]).toMatchObject({ create: { fromCurrency: 'HUF', toCurrency: 'GBP', rate: 1 / 400, mode: 'MANUAL' } })
  })

  it('carries the saved value over when a currency is no longer tracked', async () => {
    used = ['HUF', 'GBP']
    const { setAnchorCurrency } = await actions()
    expect(await setAnchorCurrency('USD')).toEqual({ ok: true })
    expect(of('lock')[1]).toEqual({
      where: { currency: 'GBP', fxAnchor: 'HUF' },
      data: { fxRate: { multiply: 0.0028 }, fxAnchor: 'USD' },
    })
  })

  it('refuses a code the app cannot total in', async () => {
    const { setAnchorCurrency } = await actions()
    await expect(setAnchorCurrency('CHF')).rejects.toThrow()
    expect(writes).toEqual([])
  })
})

describe('a currency\u2019s rate', () => {
  it('is set by hand for any tracked currency', async () => {
    rows.push(r('CHF', 'HUF', 410))
    const { setManualRate } = await actions()
    expect(await setManualRate('CHF', 412.5)).toEqual({ ok: true })
    expect(of('rate')[0]).toMatchObject({
      where: { fromCurrency_toCurrency: { fromCurrency: 'CHF', toCurrency: 'HUF' } },
      update: { rate: 412.5, mode: 'MANUAL' },
    })
  })

  it.each([['CHF', 1], ['HUF', 1], ['EUR', 0], ['EUR', Number.NaN], ['eur', 2]])('refuses %s at %s', async (code, rate) => {
    const { setManualRate } = await actions()
    expect(await setManualRate(code, rate)).toEqual({ error: expect.any(String) })
    expect(writes).toEqual([])
  })

  it('following the daily rate fetches it straight away', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ rate: 395.07 }), { status: 200 }))
    const { followDailyRate } = await actions()
    expect(await followDailyRate('EUR')).toEqual({ ok: true })
    expect(of('rate')[0]).toMatchObject({ update: { rate: 395.07, mode: 'AUTO', provider: 'frankfurter.dev' } })
  })

  it('stays as it was when the daily rate cannot be fetched', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const { followDailyRate } = await actions()
    expect(await followDailyRate('EUR')).toEqual({ error: expect.stringMatching(/Try again/) })
    expect(writes).toEqual([])
  })
})

describe('stopping a currency', () => {
  it('first gives a rate of its own to one that was reached through it', async () => {
    anchor = 'USD'
    const { removeTrackedCurrency } = await actions()
    expect(await removeTrackedCurrency('HUF')).toEqual({ ok: true })
    expect(writes.map(([name]) => name)).toEqual(['rate', 'remove'])
    expect(of('rate')[0]).toMatchObject({ create: { fromCurrency: 'EUR', toCurrency: 'USD', rate: expect.closeTo(396 * 0.0028) } })
    expect(of('remove')).toEqual([{ where: { OR: [{ fromCurrency: 'HUF' }, { toCurrency: 'HUF' }] } }])
  })

  it('refuses the main currency', async () => {
    const { removeTrackedCurrency } = await actions()
    expect(await removeTrackedCurrency('HUF')).toEqual({ error: expect.stringMatching(/main currency/) })
    expect(writes).toEqual([])
  })
})

it('none of them answer without a sign-in', async () => {
  authMock.mockResolvedValue(null)
  const { setAnchorCurrency, setManualRate, followDailyRate, removeTrackedCurrency } = await actions()
  for (const call of [setAnchorCurrency('USD'), setManualRate('EUR', 1), followDailyRate('EUR'), removeTrackedCurrency('EUR')]) {
    await expect(call).rejects.toThrow('Unauthorised')
  }
  expect(writes).toEqual([])
})
