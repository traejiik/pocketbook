import { Prisma } from '@prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.fn()
const categoryFindUnique = vi.fn()
const txCreate = vi.fn()
const txUpdate = vi.fn()
const txFindUnique = vi.fn()
const outerFindUnique = vi.fn()

const client = {
  $queryRaw: vi.fn().mockResolvedValue([{ id: 'tx-1' }]),
  transaction: { create: txCreate, update: txUpdate, findUnique: txFindUnique },
  recurringRule: { findUnique: vi.fn(), update: vi.fn() },
}

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/fx', () => ({
  lockRate: vi.fn(async () => ({ fxRate: 1, fxAnchor: 'HUF' })),
  getAnchorCurrency: vi.fn(async () => 'HUF'),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    category: { findUnique: categoryFindUnique },
    transaction: { findUnique: outerFindUnique },
    $transaction: vi.fn(async (cb: (tx: typeof client) => unknown) => cb(client)),
  },
}))

const lidl = {
  date: '2026-12-06', description: 'LIDL', amount: 3490, currency: 'HUF' as const,
  type: 'EXPENSE' as const, categoryId: 'groceries',
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  authMock.mockResolvedValue({ user: { id: 'user-1' } })
  categoryFindUnique.mockResolvedValue({ kind: 'EXPENSE', name: 'Groceries' })
  txCreate.mockResolvedValue({ id: 'tx-new' })
  outerFindUnique.mockResolvedValue(null)
})

describe('createTransaction', () => {
  it('stores the source, client key and review flag, signed by type', async () => {
    const { createTransaction } = await import('@/lib/transactions/create')
    const result = await createTransaction(lidl, { source: 'WALLET', clientId: 'wallet-1', needsReview: true })
    expect(result).toEqual({ ok: true, id: 'tx-new' })
    expect(txCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        amount: -3490, source: 'WALLET', clientId: 'wallet-1', needsReview: true, fxRate: 1, fxAnchor: 'HUF',
      }),
    })
  })

  it('returns the existing row for a repeated client key and writes nothing', async () => {
    outerFindUnique.mockResolvedValue({ id: 'tx-old' })
    const { createTransaction } = await import('@/lib/transactions/create')
    const result = await createTransaction(lidl, { source: 'WALLET', clientId: 'wallet-1' })
    expect(result).toEqual({ ok: true, id: 'tx-old', duplicate: true })
    expect(txCreate).not.toHaveBeenCalled()
  })

  it('answers a lost unique race with the winning row', async () => {
    outerFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'tx-winner' })
    txCreate.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002', clientVersion: 'test',
    }))
    const { createTransaction } = await import('@/lib/transactions/create')
    expect(await createTransaction(lidl, { source: 'WALLET', clientId: 'wallet-1' }))
      .toEqual({ ok: true, id: 'tx-winner', duplicate: true })
  })

  it('rethrows a unique violation when no row holds the key', async () => {
    txCreate.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002', clientVersion: 'test',
    }))
    const { createTransaction } = await import('@/lib/transactions/create')
    await expect(createTransaction(lidl, { source: 'WALLET', clientId: 'wallet-1' })).rejects.toThrow('Unique')
  })

  it('stamps sheet entries as APP with no review', async () => {
    const { upsertTransaction } = await import('@/server-actions/transactions')
    expect(await upsertTransaction(lidl)).toEqual({ ok: true })
    expect(txCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ source: 'APP', clientId: null, needsReview: false }),
    })
  })

  it('clears the review flag when a row is edited', async () => {
    txFindUnique.mockResolvedValue({
      date: new Date('2026-12-06'), recurringRuleId: null, coversDueDate: null, currency: 'HUF', fxRate: 1, fxAnchor: 'HUF',
    })
    const { upsertTransaction } = await import('@/server-actions/transactions')
    expect(await upsertTransaction({ ...lidl, id: 'tx-1' })).toEqual({ ok: true })
    expect(txUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'tx-1' },
      data: expect.objectContaining({ needsReview: false }),
    }))
  })
})
