import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.fn()
const revalidatePathMock = vi.fn()
const categoryFindUnique = vi.fn()
const ruleFindFirst = vi.fn()
const ruleCreate = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock, revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    category: { findUnique: categoryFindUnique },
    categoryRule: { findFirst: ruleFindFirst, create: ruleCreate, deleteMany: vi.fn() },
  },
}))

describe('createRuleFromDescription', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMock.mockResolvedValue({ user: { id: 'user-1' } })
    categoryFindUnique.mockResolvedValue({ kind: 'EXPENSE' })
    ruleFindFirst.mockResolvedValue(null)
    ruleCreate.mockImplementation(async ({ data }) => ({ id: 'rule-1', ...data }))
  })

  it('stores the merchant, not the raw description, as a contains rule', async () => {
    const { createRuleFromDescription } = await import('@/server-actions/category-rules')
    expect(await createRuleFromDescription({ categoryId: 'groceries', description: 'VISA 1234 LIDL MAGYARORSZAG BP' }))
      .toEqual({ ok: true, rule: { id: 'rule-1', pattern: 'lidl', match: 'CONTAINS', categoryId: 'groceries' } })
    expect(revalidatePathMock).toHaveBeenCalledWith('/transactions')
  })

  it('refuses a description with no merchant', async () => {
    const { createRuleFromDescription } = await import('@/server-actions/category-rules')
    expect(await createRuleFromDescription({ categoryId: 'groceries', description: 'POS 1234' }))
      .toEqual({ error: expect.stringMatching(/no merchant/i) })
    expect(ruleCreate).not.toHaveBeenCalled()
  })

  it('reports a rule that already files the merchant elsewhere', async () => {
    ruleFindFirst.mockResolvedValue({ categoryId: 'dining', category: { name: 'Dining' } })
    const { createRuleFromDescription } = await import('@/server-actions/category-rules')
    expect(await createRuleFromDescription({ categoryId: 'groceries', description: 'Lidl' }))
      .toEqual({ error: expect.stringContaining('already files to Dining') })
  })
})
