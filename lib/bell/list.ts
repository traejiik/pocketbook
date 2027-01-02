import { FRESH_LIMIT, OLDER_LIMIT, type BellData, type NewNotice, type Notice } from './types'

/**
 * The list the browser shows. It changes at once and the server hears about it after,
 * so a page that refreshes in between brings an older list. `sync` joins the two.
 */
export interface ListItem extends Notice {
  /** Writes about this row that the server has not confirmed. One that fails stays counted. */
  sending?: number
  /** All confirmed, but a refresh that started before them may still arrive. */
  sent?: true
  /** Made here, and no refresh has brought it back yet. */
  local?: true
}

interface Place { at: string; id: string }

export interface BellList {
  /** Newest first. */
  items: ListItem[]
  /** All read ones, loaded or not. */
  readCount: number
  /** Never to be brought back by a refresh. */
  deleted: string[]
  /** Read ones after this place are not loaded. */
  olderFrom: Place | null
}

/** An id for a message. `crypto.randomUUID` is missing on plain http, where many home servers run. */
export function newNoticeId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

const isOlder = (a: Place, b: Place) => a.at < b.at || (a.at === b.at && a.id < b.id)
const newestFirst = (items: ListItem[]) => items.toSorted((a, b) => (isOlder(a, b) ? 1 : -1))
const countRead = (items: ListItem[]) => items.filter((item) => item.read).length
const placeOfLast = (rows: Notice[]): Place | null => {
  const last = rows.at(-1)
  return last ? { at: last.at, id: last.id } : null
}

/** The row with one more write on its way. */
const sending = (item: ListItem, change: Partial<Notice>): ListItem => ({
  ...item,
  ...change,
  sending: (item.sending ?? 0) + 1,
  sent: undefined,
})

export function startList(data: BellData): BellList {
  return { items: newestFirst([...data.fresh, ...data.read]), readCount: data.readCount, deleted: [], olderFrom: placeOfLast(data.read) }
}

/** A newer question about the same merchant takes the place of the older one, as on the server. */
export function add(list: BellList, notice: NewNotice, at: string): BellList {
  const outdated = notice.kind === 'QUESTION'
    ? list.items.find((item) => item.kind === 'QUESTION' && item.title === notice.title)
    : undefined
  const kept = outdated ? remove(list, outdated.id) : list
  return { ...kept, items: [{ ...notice, at, read: false, sending: 1, local: true }, ...kept.items] }
}

/** The server has one write about each of these. */
export function saved(list: BellList, ids: string[]): BellList {
  return {
    ...list,
    items: list.items.map((item) => {
      if (!item.sending || !ids.includes(item.id)) return item
      return item.sending > 1 ? { ...item, sending: item.sending - 1 } : { ...item, sending: undefined, sent: true }
    }),
  }
}

/** The ones that `mark` would change. */
export function toMark(list: BellList, ids: string[], read: boolean): string[] {
  return list.items.filter((item) => item.read !== read && ids.includes(item.id)).map((item) => item.id)
}

export function mark(list: BellList, ids: string[], read: boolean): BellList {
  const changed = toMark(list, ids, read)
  return {
    ...list,
    items: list.items.map((item) => (changed.includes(item.id) ? sending(item, { read }) : item)),
    readCount: list.readCount + (read ? changed.length : -changed.length),
  }
}

export function remove(list: BellList, id: string): BellList {
  const gone = list.items.find((item) => item.id === id)
  if (!gone) return list
  return {
    ...list,
    items: list.items.filter((item) => item !== gone),
    readCount: list.readCount - (gone.read ? 1 : 0),
    deleted: [...list.deleted, id],
  }
}

/** After a delete that failed. */
export function putBack(list: BellList, notice: ListItem): BellList {
  if (list.items.some((item) => item.id === notice.id)) return list
  return {
    ...list,
    items: newestFirst([...list.items, notice]),
    readCount: list.readCount + (notice.read ? 1 : 0),
    deleted: list.deleted.filter((id) => id !== notice.id),
  }
}

export function removeRead(list: BellList): BellList {
  const read = list.items.filter((item) => item.read).map((item) => item.id)
  return { items: list.items.filter((item) => !item.read), readCount: 0, deleted: [...list.deleted, ...read], olderFrom: null }
}

/** After Clear all data. */
export function removeAll(list: BellList): BellList {
  return { items: [], readCount: 0, deleted: [...list.deleted, ...list.items.map((item) => item.id)], olderFrom: null }
}

/** What an answered question became. The server wrote it already. */
export function replace(list: BellList, notice: Notice): BellList {
  const before = list.items.find((item) => item.id === notice.id)
  if (!before) return list
  return {
    ...list,
    items: list.items.map((item) => (item === before ? { ...notice, at: before.at, sent: true, local: before.local } : item)),
    readCount: list.readCount + Number(notice.read) - Number(before.read),
  }
}

export function addOlder(list: BellList, older: Notice[]): BellList {
  const fresh = older.filter((row) => !list.deleted.includes(row.id) && !list.items.some((item) => item.id === row.id))
  const items = newestFirst([...list.items, ...fresh])
  return {
    ...list,
    items,
    // The last page settles the count, whatever happened on another device.
    readCount: older.length < OLDER_LIMIT ? countRead(items) : Math.max(list.readCount, countRead(items)),
    olderFrom: placeOfLast(older) ?? list.olderFrom,
  }
}

/** The list from a refreshed page, with what it cannot know about yet. */
export function sync(list: BellList, data: BellData): BellList {
  const rows = new Map([...data.fresh, ...data.read].filter((row) => !list.deleted.includes(row.id)).map((row) => [row.id, row]))
  const freshEnd = placeOfLast(data.fresh)
  const readEnd = placeOfLast(data.read)
  const moreRead = data.readCount > data.read.length

  const kept = list.items.flatMap((item): ListItem[] => {
    const local = item.local && !rows.has(item.id) ? true : undefined
    if (item.sending) return [{ ...item, local }]
    if (item.sent) return [{ ...item, local, sent: undefined }]
    if (rows.has(item.id)) return []
    // Outside what a page loads, so its absence says nothing.
    const beyond = item.read ? moreRead && readEnd && isOlder(item, readEnd) : data.fresh.length >= FRESH_LIMIT && freshEnd && isOlder(item, freshEnd)
    return beyond ? [item] : []
  })

  let readCount = data.readCount - data.read.filter((row) => list.deleted.includes(row.id)).length
  for (const item of list.items) {
    if (!item.sending && !item.sent) continue
    const row = rows.get(item.id)
    // Known to the server but not among what it sent: it has the change already, past what a page loads.
    if (row) readCount += Number(item.read) - Number(row.read)
    else if (item.local) readCount += Number(item.read)
  }
  for (const item of kept) rows.delete(item.id)

  const items = newestFirst([...kept, ...rows.values()])
  return {
    items,
    readCount: Math.max(readCount, countRead(items)),
    deleted: list.deleted,
    olderFrom: list.olderFrom && readEnd && moreRead && isOlder(list.olderFrom, readEnd) ? list.olderFrom : readEnd,
  }
}
