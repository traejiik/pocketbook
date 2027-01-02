import bcrypt from 'bcryptjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.fn()
const deleteMany = vi.fn()
const deleteNotifications = vi.fn()
const transaction = vi.fn()
const settingsUpdate = vi.fn()
const categoryFind = vi.fn()
const revalidatePath = vi.fn()
const ownerLookup = vi.fn()
const ownerUpdate = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    aiInsight: { deleteMany },
    notification: { deleteMany: deleteNotifications },
    transaction: { deleteMany },
    recurringRule: { deleteMany },
    category: { deleteMany, findUnique: categoryFind },
    appSettings: { update: settingsUpdate, findUnique: vi.fn() },
    exchangeRate: { upsert: vi.fn(), deleteMany: vi.fn() },
    user: { findUnique: ownerLookup, updateMany: ownerUpdate },
    $transaction: transaction,
  },
}))
vi.mock('@/lib/frankfurter', () => ({ syncAllAutoRates: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: vi.fn() }))

describe('clearAllData', () => {
  beforeEach(() => {
    authMock.mockResolvedValue(null)
    vi.resetModules()
  })

  it('rejects unauthenticated callers before deleting anything', async () => {
    const { clearAllData } = await import('@/server-actions/settings')
    await expect(clearAllData()).rejects.toThrow('Unauthorised')
    expect(deleteMany).not.toHaveBeenCalled()
  })

  it('takes the notifications with it, all in one transaction', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const write = Promise.resolve({ count: 2 })
    deleteNotifications.mockReturnValue(write)
    transaction.mockImplementation((writes: Promise<unknown>[]) => Promise.all(writes))
    deleteMany.mockResolvedValue({ count: 1 })
    const { clearAllData } = await import('@/server-actions/settings')
    await clearAllData()
    expect(transaction.mock.calls[0][0]).toContain(write)
  })
})

describe('setAnchorCurrency', () => {
  beforeEach(() => {
    authMock.mockResolvedValue(null)
    vi.resetModules()
  })

  it('rejects unauthenticated callers', async () => {
    const { setAnchorCurrency } = await import('@/server-actions/settings')
    await expect(setAnchorCurrency('EUR')).rejects.toThrow('Unauthorised')
  })
})

describe('insights per month', () => {
  beforeEach(() => {
    settingsUpdate.mockReset()
    vi.resetModules()
  })

  it('saves only what Settings offers', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const { setInsightsPerMonth } = await import('@/server-actions/settings')
    await expect(setInsightsPerMonth(2 as never)).rejects.toThrow()
    expect(settingsUpdate).not.toHaveBeenCalled()
    await setInsightsPerMonth(0)
    expect(settingsUpdate).toHaveBeenCalledWith({ where: { id: 'singleton' }, data: { insightsPerMonth: 0 } })
  })
})

describe('the email on the sign-in page', () => {
  beforeEach(() => {
    settingsUpdate.mockReset()
    revalidatePath.mockReset()
    vi.resetModules()
  })

  it('rejects unauthenticated callers before writing', async () => {
    authMock.mockResolvedValue(null)
    const { setShowFullEmail } = await import('@/server-actions/settings')
    await expect(setShowFullEmail(true)).rejects.toThrow('Unauthorised')
    expect(settingsUpdate).not.toHaveBeenCalled()
  })

  it('saves on or off and nothing else', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const { setShowFullEmail } = await import('@/server-actions/settings')
    await expect(setShowFullEmail('yes' as never)).rejects.toThrow()
    expect(settingsUpdate).not.toHaveBeenCalled()
    await setShowFullEmail(true)
    expect(settingsUpdate).toHaveBeenCalledWith({ where: { id: 'singleton' }, data: { showFullEmail: true } })
    expect(revalidatePath).toHaveBeenCalledWith('/settings', 'layout')
  })
})

describe('opening balance', () => {
  beforeEach(() => {
    settingsUpdate.mockReset()
    vi.resetModules()
  })

  it('rejects unauthenticated callers before writing', async () => {
    authMock.mockResolvedValue(null)
    const { setOpeningBalance, clearOpeningBalance } = await import('@/server-actions/settings')
    await expect(setOpeningBalance({ amount: 1, currency: 'HUF', month: '2026-08' })).rejects.toThrow('Unauthorised')
    await expect(clearOpeningBalance()).rejects.toThrow('Unauthorised')
    expect(settingsUpdate).not.toHaveBeenCalled()
  })

  it('rejects a month key that is not YYYY-MM', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const { setOpeningBalance } = await import('@/server-actions/settings')
    await expect(setOpeningBalance({ amount: 1, currency: 'HUF', month: '2026-13' })).rejects.toThrow()
    await expect(setOpeningBalance({ amount: 1, currency: 'HUF', month: '2026-8' })).rejects.toThrow()
    expect(settingsUpdate).not.toHaveBeenCalled()
  })

  it('writes amount, currency and effective month to the singleton row', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const { setOpeningBalance } = await import('@/server-actions/settings')
    await setOpeningBalance({ amount: 100_000, currency: 'HUF', month: '2026-08' })
    expect(settingsUpdate).toHaveBeenCalledWith({
      where: { id: 'singleton' },
      data: { openingBalance: 100_000, openingBalanceCurrency: 'HUF', openingBalanceMonth: '2026-08' },
    })
  })

  it('clearing nulls the effective month so carry-over restarts from zero', async () => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    const { clearOpeningBalance } = await import('@/server-actions/settings')
    await clearOpeningBalance()
    expect(settingsUpdate).toHaveBeenCalledWith({
      where: { id: 'singleton' },
      data: { openingBalance: 0, openingBalanceMonth: null },
    })
  })
})

describe('setSubscriptionsCategory', () => {
  beforeEach(() => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    settingsUpdate.mockReset()
    categoryFind.mockReset()
    revalidatePath.mockClear()
    vi.resetModules()
  })

  it('saves an expense category and refreshes both pages', async () => {
    categoryFind.mockResolvedValue({ kind: 'EXPENSE' })
    const { setSubscriptionsCategory } = await import('@/server-actions/settings')
    await expect(setSubscriptionsCategory('c1')).resolves.toEqual({ ok: true })
    expect(settingsUpdate).toHaveBeenCalledWith({ where: { id: 'singleton' }, data: { subscriptionsCategoryId: 'c1' } })
    expect(revalidatePath).toHaveBeenCalledWith('/settings', 'layout')
    expect(revalidatePath).toHaveBeenCalledWith('/recurring')
  })

  it.each([null, { kind: 'INCOME' }, { kind: 'SAVINGS' }])('refuses a category that is gone or not an expense: %j', async (found) => {
    categoryFind.mockResolvedValue(found)
    const { setSubscriptionsCategory } = await import('@/server-actions/settings')
    await expect(setSubscriptionsCategory('c1')).resolves.toEqual({ error: 'Pick an expense category.' })
    expect(settingsUpdate).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated callers', async () => {
    authMock.mockResolvedValue(null)
    const { setSubscriptionsCategory } = await import('@/server-actions/settings')
    await expect(setSubscriptionsCategory('c1')).rejects.toThrow('Unauthorised')
    expect(categoryFind).not.toHaveBeenCalled()
  })
})

describe('changePassword', () => {
  const current = 'my current password'
  const next = 'a newer example password'
  const passwordHash = bcrypt.hashSync(current, 4)

  beforeEach(() => {
    authMock.mockResolvedValue({ user: { id: 'u1' } })
    ownerLookup.mockReset().mockResolvedValue({ passwordHash })
    ownerUpdate.mockReset().mockResolvedValue({ count: 1 })
  })

  it('validates new passwords before reading or changing the owner', async () => {
    const { changePassword } = await import('@/server-actions/settings')
    await expect(changePassword({ current, next: 'short' })).resolves.toMatchObject({
      error: expect.stringContaining('12 characters'),
    })
    expect(ownerLookup).not.toHaveBeenCalled()
    expect(ownerUpdate).not.toHaveBeenCalled()
  })

  // Hashes a password for real, which takes seconds while other tests run.
  it('writes the new hash and revokes sessions in one conditional update', { timeout: 20_000 }, async () => {
    const { changePassword } = await import('@/server-actions/settings')
    await expect(changePassword({ current, next })).resolves.toEqual({ success: true })
    expect(ownerUpdate).toHaveBeenCalledWith({
      where: { id: 'u1', passwordHash },
      data: { passwordHash: expect.any(String), sessionVersion: { increment: 1 } },
    })
    expect(await bcrypt.compare(next, ownerUpdate.mock.calls[0][0].data.passwordHash)).toBe(true)
  })

  it('does not overwrite a password changed by recovery during the request', async () => {
    ownerUpdate.mockResolvedValue({ count: 0 })
    const { changePassword } = await import('@/server-actions/settings')
    await expect(changePassword({ current, next })).resolves.toMatchObject({
      error: expect.stringContaining('password changed'),
    })
  })
})
