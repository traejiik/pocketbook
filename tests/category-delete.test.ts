import { beforeEach, describe, expect, it, vi } from 'vitest'

const findCategory = vi.fn()
const txCount = vi.fn()
const ruleCount = vi.fn()
const moveRules = vi.fn()
const moveTransactions = vi.fn()
const removeCategory = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: async () => ({ user: { id: 'u1' } }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/recurring/locking', () => ({ lockRecurringRules: vi.fn() }))
vi.mock('@/lib/prisma', () => {
  const tx = {
    category: { delete: removeCategory },
    transaction: { updateMany: moveTransactions },
    recurringRule: { findMany: async () => [], updateMany: moveRules },
  }
  return {
    prisma: {
      category: { findUnique: findCategory },
      transaction: { count: txCount },
      recurringRule: { count: ruleCount },
      $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    },
  }
})

const KINDS: Record<string, string> = { rent: 'EXPENSE', food: 'EXPENSE', salary: 'INCOME' }

describe('deleteCategory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    findCategory.mockImplementation(async ({ where }: { where: { id: string } }) =>
      KINDS[where.id] ? { kind: KINDS[where.id] } : null)
    txCount.mockResolvedValue(0)
    ruleCount.mockResolvedValue(0)
  })

  it('deletes an unused category without a replacement', async () => {
    const { deleteCategory } = await import('@/server-actions/categories')
    expect(await deleteCategory('rent')).toEqual({ ok: true })
    expect(removeCategory).toHaveBeenCalledWith({ where: { id: 'rent' } })
    expect(moveRules).not.toHaveBeenCalled()
  })

  it('asks for a replacement when only a recurring rule uses it', async () => {
    ruleCount.mockResolvedValue(1)
    const { deleteCategory } = await import('@/server-actions/categories')
    expect(await deleteCategory('rent')).toEqual({ error: expect.stringMatching(/expense category/) })
    expect(removeCategory).not.toHaveBeenCalled()

    expect(await deleteCategory('rent', 'food')).toEqual({ ok: true })
    expect(moveRules).toHaveBeenCalledWith({ where: { categoryId: 'rent' }, data: { categoryId: 'food' } })
    expect(moveTransactions).toHaveBeenCalledWith({ where: { categoryId: 'rent' }, data: { categoryId: 'food' } })
    expect(removeCategory).toHaveBeenCalledOnce()
  })

  it.each([
    ['another kind', 'salary'],
    ['the category itself', 'rent'],
    ['one that does not exist', 'gone'],
  ])('refuses %s as the replacement', async (_label, replacement) => {
    txCount.mockResolvedValue(3)
    const { deleteCategory } = await import('@/server-actions/categories')
    expect(await deleteCategory('rent', replacement)).toEqual({ error: expect.stringMatching(/expense category/) })
    expect(moveTransactions).not.toHaveBeenCalled()
    expect(removeCategory).not.toHaveBeenCalled()
  })

  it('says so when the category is already gone', async () => {
    const { deleteCategory } = await import('@/server-actions/categories')
    expect(await deleteCategory('gone')).toEqual({ error: expect.stringMatching(/no longer exists/) })
  })
})
