import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  add, addOlder, mark, newNoticeId, putBack, remove, removeAll, removeRead, replace, saved, startList, sync, toMark, type BellList,
} from '@/lib/bell/list'
import type { BellData, NewNotice, Notice } from '@/lib/bell/types'
import { whenText } from '@/lib/bell/text'

/** Row number n is n minutes old. */
const time = (minutesAgo: number) => new Date(Date.UTC(2027, 0, 2, 12) - minutesAgo * 60_000).toISOString()
const row = (id: string, minutesAgo: number, read = false): Notice => ({
  id, kind: 'DONE', title: id, detail: null, place: null, amount: null, category: null, read, at: time(minutesAgo),
})
const fresh = (id: string): NewNotice => ({ id, kind: 'DONE', title: id, detail: null, place: null, amount: null, category: null })
const asks = (id: string): NewNotice => ({ ...fresh(id), kind: 'QUESTION', title: 'Spar', category: { id: 'c1', name: 'Groceries', color: '#FF8A65' } })
const data = (freshRows: Notice[], readRows: Notice[] = [], readCount = readRows.length): BellData => ({ fresh: freshRows, read: readRows, readCount })
const ids = (list: BellList) => list.items.map((item) => item.id)
const isRead = (list: BellList, id: string) => list.items.find((item) => item.id === id)?.read

afterEach(() => vi.unstubAllGlobals())

describe('ids', () => {
  it('needs no crypto.randomUUID, which browsers leave out on plain http', () => {
    const { getRandomValues } = crypto
    vi.stubGlobal('crypto', { getRandomValues: getRandomValues.bind(crypto) })
    const made = new Set(Array.from({ length: 50 }, newNoticeId))
    expect(made.size).toBe(50)
    for (const id of made) expect(id).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('changes', () => {
  const start = startList(data([row('a', 2)], [row('b', 5, true), row('c', 9, true)], 40))

  it('puts a new one first', () => {
    const list = add(start, fresh('new'), time(0))
    expect(ids(list)).toEqual(['new', 'a', 'b', 'c'])
    expect(list.items[0]).toMatchObject({ read: false, at: time(0) })
  })

  it('keeps one open question per merchant', () => {
    const list = add(add(start, asks('q1'), time(1)), asks('q2'), time(0))
    expect(ids(list)).toEqual(['q2', 'a', 'b', 'c'])
  })

  it('counts only what really changed', () => {
    expect(toMark(start, ['a', 'b'], true)).toEqual(['a'])
    expect(mark(start, ['a', 'b'], true).readCount).toBe(41)
    expect(mark(start, ['a', 'b'], false).readCount).toBe(39)
  })

  it('deletes and puts back in place', () => {
    const gone = remove(start, 'b')
    expect([ids(gone), gone.readCount]).toEqual([['a', 'c'], 39])
    const back = putBack(gone, start.items[1])
    expect([ids(back), back.readCount, back.deleted]).toEqual([['a', 'b', 'c'], 40, []])
    expect(remove(start, 'nope')).toBe(start)
  })

  it('deletes all read ones, loaded or not, or everything', () => {
    expect([ids(removeRead(start)), removeRead(start).readCount]).toEqual([['a'], 0])
    expect([ids(removeAll(start)), removeAll(start).readCount]).toEqual([[], 0])
  })

  it('turns a question into its answer', () => {
    const list = replace(add(start, asks('q'), time(0)), { ...row('q', 0, true), title: '“Spar” goes to Groceries' })
    expect(list.items[0]).toMatchObject({ id: 'q', kind: 'DONE', read: true })
    expect(list.readCount).toBe(41)
  })
})

describe('older ones', () => {
  it('goes on after the last one loaded, not after an old one just marked', () => {
    const list = mark(startList(data([row('old', 900)], [row('b', 5, true)], 3)), ['old'], true)
    expect(list.olderFrom).toEqual({ at: time(5), id: 'b' })
    const more = addOlder(list, [row('c', 9, true), row('old', 900, true)])
    expect([ids(more), more.readCount]).toEqual([['b', 'c', 'old'], 3])
  })

  it('believes the last page over the count', () => {
    expect(addOlder(startList(data([], [row('b', 5, true)], 40)), []).readCount).toBe(1)
  })
})

describe('a refreshed page', () => {
  const server = data([row('a', 2)], [row('b', 5, true)])

  it('does not lose a message the server has not saved, nor show it twice after', () => {
    let list = sync(add(startList(server), fresh('new'), time(0)), server)
    expect(ids(list)).toEqual(['new', 'a', 'b'])
    // Saved, but this refresh started before.
    list = sync(saved(list, ['new']), server)
    expect(ids(list)).toEqual(['new', 'a', 'b'])
    list = sync(list, data([row('new', 0), row('a', 2)], [row('b', 5, true)]))
    expect(ids(list)).toEqual(['new', 'a', 'b'])
    // Deleted on another device.
    expect(ids(sync(list, server))).toEqual(['a', 'b'])
  })

  it('keeps one that could not be saved at all', () => {
    let list = add(startList(server), fresh('offline'), time(0))
    for (let i = 0; i < 3; i++) list = sync(list, server)
    expect(ids(list)).toContain('offline')
  })

  it('does not undo a mark that is on its way', () => {
    let list = sync(mark(startList(server), ['a'], true), server)
    expect([isRead(list, 'a'), list.readCount]).toEqual([true, 2])
    list = sync(saved(list, ['a']), server)
    expect([isRead(list, 'a'), list.readCount]).toEqual([true, 2])
    list = sync(list, data([], [row('a', 2, true), row('b', 5, true)]))
    expect([isRead(list, 'a'), list.readCount]).toEqual([true, 2])
  })

  it('waits for the last of two writes about one message', () => {
    let list = mark(add(startList(server), fresh('new'), time(0)), ['new'], true)
    list = sync(saved(list, ['new']), data([row('new', 0), row('a', 2)], [row('b', 5, true)]))
    expect(isRead(list, 'new')).toBe(true)
    list = sync(list, data([row('new', 0), row('a', 2)], [row('b', 5, true)]))
    expect([isRead(list, 'new'), list.readCount]).toEqual([true, 2])
  })

  it('never brings back a deleted one', () => {
    const list = sync(remove(startList(server), 'b'), server)
    expect([ids(list), list.readCount]).toEqual([['a'], 0])
    expect(ids(sync(removeAll(startList(server)), server))).toEqual([])
  })

  it('takes the rest from the server', () => {
    const list = sync(startList(server), data([row('z', 1)], [{ ...row('a', 2, true), title: 'Renamed' }]))
    expect(list.items.map((item) => [item.id, item.title, item.read])).toEqual([['z', 'z', false], ['a', 'Renamed', true]])
    expect(list.readCount).toBe(1)
  })

  it('keeps older ones already shown', () => {
    const page = Array.from({ length: 30 }, (_, i) => row(`r${i}`, 10 + i, true))
    const list = sync(addOlder(startList(data([], page, 200)), [row('older', 500, true)]), data([], page, 200))
    expect(ids(list)).toContain('older')
    expect(list.olderFrom?.id).toBe('older')
  })

  it('counts right after a hundred are marked at once', () => {
    const many = Array.from({ length: 100 }, (_, i) => row(`n${String(i).padStart(3, '0')}`, i + 1))
    let list = mark(startList(data(many)), many.map((m) => m.id), true)
    list = saved(list, many.map((m) => m.id))
    list = sync(list, data([], many.slice(0, 30).map((m) => ({ ...m, read: true })), 100))
    expect([list.items.length, list.readCount]).toEqual([100, 100])
  })
})

describe('whenText', () => {
  const now = new Date(2027, 0, 2, 14, 30)
  it.each([
    [new Date(2027, 0, 2, 14, 29, 30), 'Now'],
    [new Date(2027, 0, 2, 14, 31), 'Now'],
    [new Date(2027, 0, 2, 0, 5), '00:05'],
    [new Date(2027, 0, 1, 23, 59), 'Yesterday'],
    [new Date(2026, 11, 28, 9), '28 Dec 2026'],
  ])('%s is %s', (at, text) => expect(whenText(at.toISOString(), now)).toBe(text))
  it('leaves the year out of this year', () => {
    expect(whenText(new Date(2027, 0, 2, 9).toISOString(), new Date(2027, 2, 1))).toBe('2 Jan')
  })
})
