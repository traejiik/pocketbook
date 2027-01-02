import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  createMany: vi.fn(),
  deleteMany: vi.fn(),
  updateMany: vi.fn(),
  update: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  count: vi.fn(),
  remember: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ auth: m.auth }))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath, revalidateTag: m.revalidateTag }))
vi.mock('@/server-actions/category-rules', () => ({ createRuleFromDescription: m.remember }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    notification: {
      createMany: m.createMany, deleteMany: m.deleteMany, updateMany: m.updateMany,
      update: m.update, findMany: m.findMany, findUnique: m.findUnique, count: m.count,
    },
    $transaction: (writes: Promise<unknown>[]) => Promise.all(writes),
  },
}))

import * as bell from '@/server-actions/bell'
import { getBell } from '@/lib/bell/read'
import type { NewNotice } from '@/lib/bell/types'

const done: NewNotice = { id: 'abcdefghij0123456789', kind: 'DONE', title: 'Gym archived', detail: null, place: 'Recurring', amount: null, category: null }
const added: NewNotice = {
  ...done, kind: 'ADDED', title: 'Spar weekly shop', detail: 'Added to Groceries',
  amount: { value: 15600, currency: 'HUF', type: 'EXPENSE' }, category: { id: null, name: 'Groceries', color: '#FF8A65' },
}
const question: NewNotice = { ...done, kind: 'QUESTION', title: 'Spar', detail: 'From now on', category: { id: 'groceries', name: 'Groceries', color: '#FF8A65' } }
const row = {
  id: 'n1', kind: 'DONE', title: 'Gym archived', detail: null, place: 'Recurring', amount: null, currency: null, type: null,
  categoryName: null, categoryColor: null, askCategoryId: null, askCategory: null, read: false, createdAt: new Date('2027-01-02T12:00:00Z'),
}
const asked = { ...row, kind: 'QUESTION', title: 'Spar', detail: 'From now on', askCategoryId: 'groceries', askCategory: { name: 'Food', color: '#3FBF7F' } }

beforeEach(() => {
  vi.resetAllMocks()
  m.auth.mockResolvedValue({ user: { id: 'u1' } })
  m.findMany.mockResolvedValue([])
  m.count.mockResolvedValue(0)
  m.update.mockImplementation(async ({ data }) => ({ ...row, ...data }))
})

describe('without a session', () => {
  it.each([
    ['saveNotice', () => bell.saveNotice(done)],
    ['markNotices', () => bell.markNotices(['n1'], true)],
    ['deleteNotice', () => bell.deleteNotice('n1')],
    ['deleteReadNotices', () => bell.deleteReadNotices()],
    ['olderNotices', () => bell.olderNotices({ at: '2027-01-01T00:00:00.000Z', id: 'n1' })],
    ['answerQuestion', () => bell.answerQuestion('n1', true, 'toast')],
  ])('%s touches nothing', async (_name, call) => {
    m.auth.mockResolvedValue(null)
    await expect(call()).rejects.toThrow('Unauthorised')
    for (const write of [m.createMany, m.updateMany, m.deleteMany, m.update, m.findMany, m.findUnique]) expect(write).not.toHaveBeenCalled()
  })
})

describe('saveNotice', () => {
  it('saves what was added, and a repeat writes nothing twice', async () => {
    expect(await bell.saveNotice(added)).toEqual({ ok: true })
    expect(m.createMany).toHaveBeenCalledWith({
      data: [{
        id: added.id, kind: 'ADDED', title: 'Spar weekly shop', detail: 'Added to Groceries', place: 'Recurring',
        amount: 15600, currency: 'HUF', type: 'EXPENSE', categoryName: 'Groceries', categoryColor: '#FF8A65', askCategoryId: null,
      }],
      skipDuplicates: true,
    })
    expect(m.deleteMany).not.toHaveBeenCalled()
  })

  it.each([
    ['an unknown kind', { ...done, kind: 'WARNING' }],
    ['an unknown currency', { ...added, amount: { ...added.amount, currency: 'RON' } }],
    ['an unknown type', { ...added, amount: { ...added.amount, type: 'TRANSFER' } }],
    ['a colour that is not hex', { ...added, category: { ...added.category, color: 'red' } }],
    ['a note', { ...added, note: 'for the party' }],
    ['an empty title', { ...done, title: '  ' }],
    ['a question about no category', { ...question, category: null }],
  ])('refuses %s', async (_name, input) => {
    expect(await bell.saveNotice(input as NewNotice)).toHaveProperty('error')
    expect(m.createMany).not.toHaveBeenCalled()
  })

  it('cuts long text instead of losing the message', async () => {
    await bell.saveNotice({ ...done, title: 'a'.repeat(500), detail: 'b'.repeat(5000) })
    const [saved] = m.createMany.mock.calls[0][0].data
    expect(saved.title).toHaveLength(120)
    expect(saved.detail).toHaveLength(300)
    expect(saved.title.endsWith('…')).toBe(true)
  })

  it('keeps one question per merchant', async () => {
    await bell.saveNotice(question)
    expect(m.deleteMany).toHaveBeenCalledWith({ where: { kind: 'QUESTION', title: 'Spar', id: { not: question.id } } })
    expect(m.createMany.mock.calls[0][0].data[0]).toMatchObject({ askCategoryId: 'groceries', categoryName: null, categoryColor: null })
  })

  it('answers when the category is gone', async () => {
    m.createMany.mockRejectedValue(new Error('foreign key'))
    expect(await bell.saveNotice(question)).toHaveProperty('error')
  })
})

describe('changing what is there', () => {
  it('marks up to 100', async () => {
    await bell.markNotices(['n1', 'n2'], false)
    expect(m.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['n1', 'n2'] } }, data: { read: false } })
    await expect(bell.markNotices(Array(101).fill('n'), true)).rejects.toThrow()
  })

  it('deletes one, or only the read ones', async () => {
    await bell.deleteNotice('n1')
    expect(m.deleteMany).toHaveBeenLastCalledWith({ where: { id: 'n1' } })
    await bell.deleteReadNotices()
    expect(m.deleteMany).toHaveBeenLastCalledWith({ where: { read: true } })
  })

  it('loads older read ones, also when two share a time', async () => {
    m.findMany.mockResolvedValue([row])
    const at = '2027-01-01T00:00:00.000Z'
    expect(await bell.olderNotices({ at, id: 'n9' })).toEqual([expect.objectContaining({ id: 'n1', at: '2027-01-02T12:00:00.000Z' })])
    expect(m.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { read: true, OR: [{ createdAt: { lt: new Date(at) } }, { createdAt: new Date(at), id: { lt: 'n9' } }] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
    }))
  })
})

describe('answerQuestion', () => {
  it('remembers, and the question becomes its answer', async () => {
    m.findUnique.mockResolvedValue(asked)
    m.remember.mockResolvedValue({ ok: true, rule: {} })
    const result = await bell.answerQuestion('n1', true, 'toast')
    expect(m.remember).toHaveBeenCalledWith({ categoryId: 'groceries', description: 'Spar' })
    expect(m.update.mock.calls[0][0]).toMatchObject({
      where: { id: 'n1' },
      data: { kind: 'DONE', title: '“Spar” goes to Food', detail: 'From now on', read: true, askCategoryId: null },
    })
    expect(result).toEqual({ notice: expect.objectContaining({ kind: 'DONE', title: '“Spar” goes to Food', read: true }) })
  })

  it('notes a no from the toast, and drops the row after a no from the panel', async () => {
    m.findUnique.mockResolvedValue(asked)
    await bell.answerQuestion('n1', false, 'toast')
    expect(m.update.mock.calls[0][0].data).toMatchObject({ title: '“Spar” is not remembered', detail: 'Auto-file rules', read: true })
    expect(await bell.answerQuestion('n1', false, 'panel')).toEqual({ notice: null })
    expect(m.deleteMany).toHaveBeenCalledWith({ where: { id: 'n1' } })
    expect(m.remember).not.toHaveBeenCalled()
  })

  it('keeps the question when the rule is refused', async () => {
    m.findUnique.mockResolvedValue(asked)
    m.remember.mockResolvedValue({ error: '“spar” already files to Dining.' })
    expect(await bell.answerQuestion('n1', true, 'panel')).toEqual({ error: '“spar” already files to Dining.' })
    expect(m.update).not.toHaveBeenCalled()
  })

  it.each([[null], [row]])('says so when there is no such question', async (found) => {
    m.findUnique.mockResolvedValue(found)
    expect(await bell.answerQuestion('n1', true, 'toast')).toEqual({ error: 'That question is gone.' })
    expect(m.remember).not.toHaveBeenCalled()
  })
})

it('never refreshes a page', async () => {
  m.findUnique.mockResolvedValue(asked)
  m.remember.mockResolvedValue({ ok: true, rule: {} })
  await bell.saveNotice(added)
  await bell.markNotices(['n1'], true)
  await bell.deleteNotice('n1')
  await bell.deleteReadNotices()
  await bell.answerQuestion('n1', true, 'toast')
  expect(m.revalidatePath).not.toHaveBeenCalled()
  expect(m.revalidateTag).not.toHaveBeenCalled()
})

describe('getBell', () => {
  it('loads the new ones, the newest read ones and how many are read', async () => {
    m.findMany.mockResolvedValueOnce([asked]).mockResolvedValueOnce([{
      ...row, id: 'n2', kind: 'ADDED', amount: { toString: () => '4.99', valueOf: () => 4.99 }, currency: 'EUR', type: 'EXPENSE',
      categoryName: 'Fun', categoryColor: '#A4D453', read: true,
    }])
    m.count.mockResolvedValue(212)
    const data = await getBell()
    expect(m.findMany.mock.calls.map(([q]) => [q.where, q.take])).toEqual([[{ read: false }, 100], [{ read: true }, 30]])
    expect(data.readCount).toBe(212)
    // A renamed category shows its new name in the question.
    expect(data.fresh[0].category).toEqual({ id: 'groceries', name: 'Food', color: '#3FBF7F' })
    expect(data.read[0]).toMatchObject({ amount: { value: 4.99, currency: 'EUR', type: 'EXPENSE' }, category: { id: null, name: 'Fun', color: '#A4D453' } })
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  })
})
