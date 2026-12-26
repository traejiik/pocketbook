import { beforeEach, describe, expect, it, vi } from 'vitest'

const requireApiToken = vi.fn()
const createTransaction = vi.fn()
const loadResolverContext = vi.fn()
const sendInstanceNotification = vi.fn()
const txFindUnique = vi.fn()
const categoryFindMany = vi.fn()
const categoryUpsert = vi.fn()
const ruleFindMany = vi.fn()
const findSettings = vi.fn()
const fetchRate = vi.fn()

vi.mock('@/lib/api/token', () => ({ requireApiToken }))
vi.mock('@/lib/transactions/create', () => ({ createTransaction }))
vi.mock('@/lib/categorise/context', () => ({ loadResolverContext }))
vi.mock('@/lib/notifications/instance', () => ({ sendInstanceNotification }))
vi.mock('@/lib/format', async (original) => ({
  ...(await original<typeof import('@/lib/format')>()),
  civilTodayUtc: () => new Date(Date.UTC(2026, 11, 6)),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { findUnique: txFindUnique },
    category: { findMany: categoryFindMany, upsert: categoryUpsert },
    recurringRule: { findMany: ruleFindMany },
    appSettings: { findFirst: findSettings },
  },
}))

vi.stubGlobal('fetch', fetchRate)

const { POST } = await import('@/app/api/v1/transactions/route')
const { GET } = await import('@/app/api/v1/categories/route')

function post(body: unknown) {
  return POST(new Request('http://local/api/v1/transactions', {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
}

const wallet = { clientId: 'wallet-1', amount: '3 490 Ft', merchant: 'LIDL', source: 'wallet', card: 'OTP Visa', date: '2026-12-07' }

beforeEach(() => {
  vi.clearAllMocks()
  requireApiToken.mockResolvedValue({ tokenId: 'tok-1' })
  txFindUnique.mockResolvedValue(null)
  categoryFindMany.mockResolvedValue([
    { id: 'groceries', name: 'Groceries', kind: 'EXPENSE' },
    { id: 'subs', name: 'Subscriptions', kind: 'EXPENSE' },
  ])
  categoryUpsert.mockResolvedValue({ id: 'uncat', name: 'Uncategorised' })
  ruleFindMany.mockResolvedValue([])
  loadResolverContext.mockResolvedValue({
    rules: [{ id: 'rule-lidl', pattern: 'lidl', match: 'CONTAINS', categoryId: 'groceries', kind: 'EXPENSE', createdAt: '2026-12-01T00:00:00Z' }],
    history: {},
  })
  createTransaction.mockResolvedValue({ ok: true, id: 'tx-new' })
  sendInstanceNotification.mockResolvedValue({ delivered: true })
  findSettings.mockResolvedValue({ anchorCurrency: 'HUF' })
  fetchRate.mockImplementation(async () => Response.json({ rate: 68.504 }))
})

describe('POST /api/v1/transactions', () => {
  it('logs a Wallet payment filed by rule: 201, signed by the core, keyed by clientId', async () => {
    const res = await post(wallet)
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({
      id: 'tx-new', description: 'LIDL', amount: 3490, currency: 'HUF',
      category: { id: 'groceries', name: 'Groceries' }, needsReview: false,
      message: 'Logged LIDL, 3490 Ft, under Groceries.',
    })
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-12-07', amount: 3490, currency: 'HUF', type: 'EXPENSE', categoryId: 'groceries', categoryRuleId: 'rule-lidl' }),
      { source: 'WALLET', clientId: 'wallet-1', needsReview: false },
    )
  })

  it('uses the sent date verbatim even when the server day differs', async () => {
    await post({ ...wallet, date: '2026-12-07' })
    expect(createTransaction.mock.calls[0][0].date).toBe('2026-12-07')
    await post({ ...wallet, clientId: 'wallet-2', date: undefined })
    expect(createTransaction.mock.calls[1][0].date).toBe('2026-12-06')
  })

  it('files an unknown merchant under Uncategorised, for review', async () => {
    const res = await post({ ...wallet, merchant: 'Corner shop' })
    expect(res.status).toBe(201)
    expect((await res.json()).message).toBe('Logged Corner shop, 3490 Ft, under Uncategorised. Check the category in Pocketbook.')
    expect(categoryUpsert).toHaveBeenCalledTimes(1)
    expect(categoryUpsert.mock.calls[0][0].where).toEqual({ name_kind: { name: 'Uncategorised', kind: 'EXPENSE' } })
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'uncat' }),
      expect.objectContaining({ needsReview: true }),
    )
  })

  it('answers a repeated clientId with the first row and does no work', async () => {
    txFindUnique.mockResolvedValue({ id: 'tx-old' })
    const res = await post(wallet)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'tx-old', duplicate: true, message: 'Already logged.' })
    expect(createTransaction).not.toHaveBeenCalled()
  })

  it('reports a duplicate the core caught in a race', async () => {
    createTransaction.mockResolvedValue({ ok: true, id: 'tx-winner', duplicate: true })
    const res = await post(wallet)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'tx-winner', duplicate: true, message: 'Already logged.' })
  })

  it('settles a subscription early instead of logging it twice', async () => {
    ruleFindMany.mockResolvedValue([{
      id: 'rule-spotify', name: 'Spotify', amount: -2190, currency: 'HUF', categoryId: 'subs',
      nextDue: new Date(Date.UTC(2026, 11, 8)), transactions: [],
    }])
    const res = await post({ ...wallet, merchant: 'SPOTIFY P2A9F3C1', amount: '2 190 Ft' })
    expect(res.status).toBe(201)
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'subs', recurringRuleId: 'rule-spotify', logEarly: true, expectedDueDate: '2026-12-08', categoryRuleId: undefined }),
      expect.objectContaining({ needsReview: false }),
    )
  })

  it('wallet payment after generation: answers with the generated row', async () => {
    ruleFindMany.mockResolvedValue([{
      id: 'rule-spotify', name: 'Spotify', amount: -2190, currency: 'HUF', categoryId: 'subs',
      nextDue: new Date(Date.UTC(2027, 0, 6)),
      transactions: [{ id: 'tx-gen', date: new Date(Date.UTC(2026, 11, 6)), coversDueDate: null }],
    }])
    const res = await post({ ...wallet, merchant: 'Spotify', amount: '2 190 Ft' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'tx-gen', duplicate: true, matched: 'recurring', message: 'Already logged as a recurring charge.' })
    expect(createTransaction).not.toHaveBeenCalled()
  })

  it('unsupported currency alerts: 422, nothing written, one alert', async () => {
    const res = await post({ ...wallet, amount: '12 kr' })
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'Unsupported currency KR', message: 'Not logged: Unsupported currency KR. Add it by hand.' })
    expect(fetchRate).not.toHaveBeenCalled()
    expect(createTransaction).not.toHaveBeenCalled()
    expect(sendInstanceNotification).toHaveBeenCalledTimes(1)
    expect(sendInstanceNotification.mock.calls[0][0]).toMatchObject({ type: 'systemAlerts', title: 'Payment not logged', description: 'LIDL · 12 kr: unsupported currency KR. Add it by hand.' })
  })

  describe('a payment in a currency Pocketbook does not track', () => {
    // The amount as the Wallet automation really sent it.
    const lunapark = { ...wallet, clientId: 'wallet-ron', amount: '40,00 RON', merchant: 'Romania Lunapark Srl', date: '2026-12-05' }

    it('is converted at its own day’s rate, keeps the original and waits for review', async () => {
      const res = await post(lunapark)
      expect(res.status).toBe(201)
      expect(await res.json()).toEqual({
        id: 'tx-new', description: 'Romania Lunapark Srl', amount: 2740, currency: 'HUF',
        original: { amount: 40, currency: 'RON' },
        category: { id: 'uncat', name: 'Uncategorised' }, needsReview: true,
        message: 'Logged Romania Lunapark Srl, 2740 Ft (from 40 RON), under Uncategorised. Check the amount and category in Pocketbook.',
      })
      expect(fetchRate).toHaveBeenCalledTimes(1)
      expect(fetchRate.mock.calls[0][0]).toBe('https://api.frankfurter.dev/v2/rate/RON/HUF?date=2026-12-05')
      expect(createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2026-12-05', amount: 2740, currency: 'HUF', original: { amount: 40, currency: 'RON' } }),
        { source: 'WALLET', clientId: 'wallet-ron', needsReview: true },
      )
      expect(sendInstanceNotification).not.toHaveBeenCalled()
    })

    it('still files by rule, and asks for the amount only', async () => {
      const res = await post({ ...lunapark, merchant: 'LIDL Cluj' })
      const body = await res.json()
      expect(body).toMatchObject({ category: { id: 'groceries' }, needsReview: true })
      expect(body.message).toBe('Logged LIDL Cluj, 2740 Ft (from 40 RON), under Groceries. Check the amount in Pocketbook.')
    })

    it('converts to another anchor with cents', async () => {
      findSettings.mockResolvedValue({ anchorCurrency: 'EUR' })
      fetchRate.mockImplementation(async () => Response.json({ rate: 0.18695 }))
      expect(await (await post(lunapark)).json()).toMatchObject({ amount: 7.48, currency: 'EUR' })
      expect(fetchRate.mock.calls[0][0]).toContain('/RON/EUR?')
    })

    it('settles a subscription the converted amount matches, still for review', async () => {
      ruleFindMany.mockResolvedValue([{
        id: 'rule-spotify', name: 'Spotify', amount: -2700, currency: 'HUF', categoryId: 'subs',
        nextDue: new Date(Date.UTC(2026, 11, 6)), transactions: [],
      }])
      await post({ ...lunapark, merchant: 'Spotify' })
      expect(createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ recurringRuleId: 'rule-spotify', logEarly: true, amount: 2740 }),
        expect.objectContaining({ needsReview: true }),
      )
    })

    it('uses the latest rate when the phone’s day has not reached the service', async () => {
      fetchRate.mockImplementationOnce(async () => Response.json({ status: 404 }, { status: 404 }))
      const res = await post({ ...lunapark, date: '2026-12-07' })
      expect(res.status).toBe(201)
      expect(fetchRate.mock.calls.map(([url]) => url)).toEqual([
        'https://api.frankfurter.dev/v2/rate/RON/HUF?date=2026-12-07',
        'https://api.frankfurter.dev/v2/rate/RON/HUF',
      ])
    })

    it.each([
      ['a past day without a rate', async () => Response.json({ status: 404 }, { status: 404 })],
      ['a service that does not answer', async () => { throw new DOMException('timed out', 'TimeoutError') }],
      ['a rate that rounds to nothing', async () => Response.json({ rate: 0.0001 })],
    ])('refuses and alerts on %s', async (_, answer) => {
      fetchRate.mockImplementation(answer)
      const res = await post(lunapark)
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ error: 'No exchange rate for RON', message: 'Not logged: No exchange rate for RON. Add it by hand.' })
      expect(fetchRate).toHaveBeenCalledTimes(1)
      expect(createTransaction).not.toHaveBeenCalled()
      expect(sendInstanceNotification).toHaveBeenCalledTimes(1)
      expect(sendInstanceNotification.mock.calls[0][0].description).toBe('Romania Lunapark Srl · 40,00 RON: no exchange rate for RON. Add it by hand.')
    })

    it('answers a repeat without asking for a rate', async () => {
      txFindUnique.mockResolvedValue({ id: 'tx-old' })
      expect((await post(lunapark)).status).toBe(200)
      expect(fetchRate).not.toHaveBeenCalled()
    })
  })

  it('refuses bad input without alerting', async () => {
    expect((await post('not json')).status).toBe(400)
    expect((await post({ clientId: 'c', amount: '12 Ft' })).status).toBe(422)
    expect((await post({ ...wallet, amount: 'abc' })).status).toBe(422)
    expect((await post({ ...wallet, type: 'SAVINGS' })).status).toBe(422)
    expect(sendInstanceNotification).not.toHaveBeenCalled()
    expect(createTransaction).not.toHaveBeenCalled()
  })

  it('passes a core rejection through as 422', async () => {
    createTransaction.mockResolvedValue({ error: 'Category not found.' })
    const res = await post(wallet)
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'Category not found.', message: 'Not logged: Category not found. Add it by hand.' })
  })

  it('passes the token check refusal through, with a message', async () => {
    requireApiToken.mockResolvedValue(Response.json({ error: 'Unauthorised' }, { status: 401 }))
    const res = await post(wallet)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorised', message: 'Not logged: Unauthorised. Add it by hand.' })
    expect(txFindUnique).not.toHaveBeenCalled()
  })
})

describe('GET /api/v1/categories', () => {
  function get(query = '') {
    return GET(new Request(`http://local/api/v1/categories${query}`, { headers: { authorization: 'Bearer x' } }))
  }

  it('lists the type’s categories by name', async () => {
    categoryFindMany.mockResolvedValue([{ id: 'groceries', name: 'Groceries' }])
    const res = await get('?type=expense')
    expect(await res.json()).toEqual({ categories: [{ id: 'groceries', name: 'Groceries' }] })
    expect(categoryFindMany).toHaveBeenCalledWith({ where: { kind: 'EXPENSE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } })
    expect(requireApiToken).toHaveBeenCalledWith(expect.any(Request), 'categories:read')
  })

  it('refuses other types and passes a scope refusal through', async () => {
    expect((await get('?type=SAVINGS')).status).toBe(422)
    requireApiToken.mockResolvedValue(Response.json({ error: 'Token lacks categories:read' }, { status: 403 }))
    expect((await get()).status).toBe(403)
  })
})
