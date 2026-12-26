import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.fn()
const revalidatePathMock = vi.fn()
const revalidateTagMock = vi.fn()
const categoryCreate = vi.fn()
const categoryUpdate = vi.fn()
const categoryFindFirst = vi.fn()
const categoryFindMany = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({
  revalidatePath: revalidatePathMock,
  revalidateTag: revalidateTagMock,
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { category: { create: categoryCreate, update: categoryUpdate, findFirst: categoryFindFirst, findMany: categoryFindMany } },
}))

const base = { name: 'Transfers', color: '#8E97A8', kind: 'EXPENSE' as const }

describe('upsertCategory and the balance flag', () => {
  beforeEach(() => {
    vi.resetModules()
    authMock.mockResolvedValue({ user: { id: 'user-1' } })
    categoryCreate.mockResolvedValue({})
    categoryUpdate.mockResolvedValue({})
  })

  it('stores includeInBalance when a category is toggled out of the balance', async () => {
    const { upsertCategory } = await import('@/server-actions/categories')

    await upsertCategory({ id: 'cat-1', ...base, includeInBalance: false })

    expect(categoryUpdate).toHaveBeenCalledWith({
      where: { id: 'cat-1' },
      data: { ...base, includeInBalance: false, includeInSavings: true },
    })
  })

  it('defaults new categories to counting toward the balance', async () => {
    const { upsertCategory } = await import('@/server-actions/categories')

    await upsertCategory(base)

    expect(categoryCreate).toHaveBeenCalledWith({ data: { ...base, includeInBalance: true, includeInSavings: true } })
  })

  it('invalidates the categories tag so the carry-over read is re-derived', async () => {
    const { upsertCategory } = await import('@/server-actions/categories')
    const { CACHE_TAGS } = await import('@/lib/cache')

    await upsertCategory({ id: 'cat-1', ...base, includeInBalance: false })

    expect(revalidateTagMock).toHaveBeenCalledWith(CACHE_TAGS.categories, { expire: 0 })
    for (const path of ['/dashboard', '/transactions', '/insights']) {
      expect(revalidatePathMock).toHaveBeenCalledWith(path)
    }
  })
})

describe('upsertCategory and the savings flag', () => {
  beforeEach(() => {
    vi.resetModules()
    authMock.mockResolvedValue({ user: { id: 'user-1' } })
    categoryUpdate.mockReset().mockResolvedValue({})
  })

  it.each([[true, true], [true, false], [false, true], [false, false]])(
    'saves balance %s with savings %s for a savings category',
    async (includeInBalance, includeInSavings) => {
      const { upsertCategory } = await import('@/server-actions/categories')
      await upsertCategory({ id: 'cat-1', ...base, kind: 'SAVINGS', includeInBalance, includeInSavings })
      expect(categoryUpdate).toHaveBeenCalledWith({
        where: { id: 'cat-1' },
        data: { ...base, kind: 'SAVINGS', includeInBalance, includeInSavings },
      })
    },
  )

  it.each(['EXPENSE', 'INCOME'] as const)('never leaves a hidden "off" on an %s category', async (kind) => {
    const { upsertCategory } = await import('@/server-actions/categories')
    await upsertCategory({ id: 'cat-1', ...base, kind, includeInSavings: false })
    expect(categoryUpdate.mock.calls[0][0].data).toMatchObject({ kind, includeInSavings: true })
  })
})

describe('createCategoryFromImport', () => {
  beforeEach(() => { categoryFindMany.mockResolvedValue([]) })

  it('takes a colour no category of that kind uses', async () => {
    const { createCategoryFromImport } = await import('@/server-actions/categories')
    const { CATEGORY_PALETTE } = await import('@/lib/colors')
    categoryFindFirst.mockResolvedValue(null)
    categoryFindMany.mockResolvedValue(CATEGORY_PALETTE.slice(1).map((hex) => ({ color: hex.toLowerCase() })))
    categoryCreate.mockImplementation(async ({ data }: { data: { name: string; color: string; kind: string } }) => ({ id: 'cat-new', ...data }))

    expect(await createCategoryFromImport('Dining', 'EXPENSE')).toMatchObject({ color: CATEGORY_PALETTE[0] })
    expect(categoryFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { kind: 'EXPENSE' } }))
  })

  it('creates the category with a palette colour and returns it for the review', async () => {
    const { createCategoryFromImport } = await import('@/server-actions/categories')
    const { CATEGORY_PALETTE } = await import('@/lib/colors')
    categoryFindFirst.mockResolvedValue(null)
    categoryCreate.mockImplementation(async ({ data }: { data: { name: string; color: string; kind: string } }) => ({ id: 'cat-new', ...data }))

    const result = await createCategoryFromImport('Dining', 'EXPENSE')

    expect(result).toMatchObject({ id: 'cat-new', name: 'Dining', kind: 'EXPENSE' })
    if ('error' in result) throw new Error(result.error)
    expect(CATEGORY_PALETTE).toContain(result.color)
    expect(revalidateTagMock).toHaveBeenCalled()
  })

  it('returns the existing category instead of creating a duplicate', async () => {
    const { createCategoryFromImport } = await import('@/server-actions/categories')
    categoryFindFirst.mockResolvedValue({ id: 'cat-old', name: 'Dining', color: '#FF6B6B', kind: 'EXPENSE' })

    expect(await createCategoryFromImport('dining', 'EXPENSE')).toEqual({ id: 'cat-old', name: 'Dining', color: '#FF6B6B', kind: 'EXPENSE' })
    expect(categoryCreate).not.toHaveBeenCalled()
  })

  it('rejects an empty name', async () => {
    const { createCategoryFromImport } = await import('@/server-actions/categories')
    expect(await createCategoryFromImport('   ', 'EXPENSE')).toEqual({ error: 'That category name is not valid.' })
  })
})
