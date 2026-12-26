import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SerializedTx } from '@/components/transactions/TransactionsView'

const txCreate = vi.fn()
const txUpdate = vi.fn()
const txFindMany = vi.fn()
const txCreateMany = vi.fn()
const CATS = [{ id: 'transit', name: 'Transport', kind: 'EXPENSE' }]

const client = {
  $queryRaw: vi.fn(async () => []),
  category: { findMany: vi.fn(async () => CATS), findUnique: vi.fn(async () => CATS[0]) },
  recurringRule: { findMany: vi.fn(async () => []) },
  categoryRule: { findMany: vi.fn(async () => []) },
  transaction: {
    create: txCreate, update: txUpdate, findMany: txFindMany, createMany: txCreateMany, groupBy: vi.fn(async () => []),
    findUnique: vi.fn(async () => ({
      date: new Date('2026-12-20'), recurringRuleId: null, coversDueDate: null, currency: 'HUF', fxRate: 1, fxAnchor: 'HUF',
    })),
  },
}

vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => ({ user: { id: 'owner' } })) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/fx', () => ({
  lockRate: vi.fn(async () => ({ fxRate: 1, fxAnchor: 'HUF' })),
  getAnchorCurrency: vi.fn(async () => 'HUF'),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { ...client, $transaction: vi.fn(async (cb: (tx: typeof client) => unknown) => cb(client)) },
}))

const { NOTE_MAX, noteSchema } = await import('@/lib/transactions/note')
const { upsertTransaction } = await import('@/server-actions/transactions')
const { exportTransactionsCsv } = await import('@/server-actions/export')
const { classifyImportRows, importTransactions, parseTransactionRows } = await import('@/lib/import/transactions')
const { matchesSearch, rowLabelFor } = await import('@/components/transactions/rows')
const { TransactionSearchFrame } = await import('@/components/transactions/MobileTransactions')

const transit = {
  date: '2026-12-20', description: 'Christmas Transit', amount: 6035, currency: 'HUF' as const,
  type: 'EXPENSE' as const, categoryId: 'transit',
}
const row = {
  ...transit, id: 'tx-1', amount: -6035, amountAnchor: -6035, recurringRuleId: null, note: 'Ticket + HU pass',
  category: { id: 'transit', name: 'Transport', color: '#3B82F6', kind: 'EXPENSE', includeInBalance: true },
} as SerializedTx

beforeEach(() => {
  txCreate.mockReset().mockResolvedValue({ id: 'tx-new' })
  txUpdate.mockReset()
  txFindMany.mockReset().mockResolvedValue([])
  txCreateMany.mockReset().mockImplementation(async ({ data }: { data: unknown[] }) => ({ count: data.length }))
})

describe('noteSchema', () => {
  it('trims, keeps line breaks as \\n and turns blank into null', () => {
    expect(noteSchema.parse('  a\r\nb \n')).toBe('a\nb')
    expect(noteSchema.parse(' \n ')).toBeNull()
  })

  it('measures the limit after trimming', () => {
    expect(noteSchema.safeParse(` ${'x'.repeat(NOTE_MAX)} `).success).toBe(true)
    expect(noteSchema.safeParse('x'.repeat(NOTE_MAX + 1)).success).toBe(false)
  })
})

describe('saving a note', () => {
  it('stores it on a new transaction, and null when there is none', async () => {
    await upsertTransaction({ ...transit, note: ' Ticket + HU pass ' })
    expect(txCreate.mock.calls[0][0].data.note).toBe('Ticket + HU pass')
    await upsertTransaction(transit)
    expect(txCreate.mock.calls[1][0].data.note).toBeNull()
  })

  it('clears it when emptied, but keeps it when the edit did not send one', async () => {
    await upsertTransaction({ ...transit, id: 'tx-1', note: '' })
    expect(txUpdate.mock.calls[0][0].data.note).toBeNull()
    await upsertTransaction({ ...transit, id: 'tx-1' })
    expect(txUpdate.mock.calls[1][0].data.note).toBeUndefined()
  })
})

describe('finding and showing a note', () => {
  it('searches the note as well as the description and category', () => {
    for (const q of ['hu pass', 'christmas', 'TRANSPORT', '']) expect(matchesSearch(row, q)).toBe(true)
    expect(matchesSearch(row, 'groceries')).toBe(false)
    expect(matchesSearch({ ...row, note: null }, 'hu pass')).toBe(false)
  })

  it('marks only rows that have one, in the row and its accessible name', () => {
    const render = (tx: SerializedTx) => renderToStaticMarkup(createElement(TransactionSearchFrame, {
      q: 'christmas', setSearch: () => {}, searchGroups: [{ date: tx.date, items: [tx] }], searchCount: 1,
      toHuf: () => -6035, anchorCurrency: 'HUF', monthLabel: 'December 2026', urlQuery: 'christmas',
      onRowClick: () => {}, closedControls: () => null, ledger: null,
    }))
    expect(render(row)).toContain('title="Ticket + HU pass"')
    expect(render({ ...row, note: null })).not.toContain('title=')
    expect(rowLabelFor(row)).toMatch(/, has a note$/)
    expect(rowLabelFor({ ...row, note: null })).not.toMatch(/note/)
  })
})

describe('notes in CSV files', () => {
  const HEADER = 'date,description,amount,currency,type,category,note'
  const note = 'Ticket, "return"\nHU pass'

  it('exports a multi-line note that reads back unchanged, as a duplicate', async () => {
    const stored = {
      ...transit, date: new Date('2026-12-20'), note, amount: -6035, fxRate: 1, fxAnchor: 'HUF',
      category: CATS[0], recurringRule: null, recurringRuleId: null, coversDueDate: null,
    }
    txFindMany.mockResolvedValue([stored])
    const result = await exportTransactionsCsv({ all: true })
    if ('error' in result) throw new Error(result.error)
    const parsed = parseTransactionRows(result.csv)
    expect(parsed[0].value?.note).toBe(note)
    // The ledger row may have a different note, or none: still the same payment.
    txFindMany.mockResolvedValue([{ ...stored, note: null }])
    expect((await classifyImportRows(parsed))[0]).toMatchObject({ status: 'duplicate', note })
  })

  it('imports a note, and leaves it null for a file without the column', async () => {
    await importTransactions(`${HEADER}\n2026-12-20,Transit,6035,HUF,EXPENSE,Transport,HU pass`)
    expect(txCreateMany.mock.calls[0][0].data[0].note).toBe('HU pass')
    await importTransactions('date,description,amount,currency,type,category\n2026-12-20,Transit,6035,HUF,EXPENSE,Transport')
    expect(txCreateMany.mock.calls[1][0].data[0].note).toBeNull()
  })

  it('reports a note that is too long as that row’s error', () => {
    const [parsed] = parseTransactionRows(`${HEADER}\n2026-12-20,Transit,6035,HUF,EXPENSE,Transport,${'x'.repeat(NOTE_MAX + 1)}`)
    expect(parsed).toMatchObject({ value: null, errors: [`Note is longer than ${NOTE_MAX} characters`] })
  })
})

describe('a converted payment', () => {
  const paid = { originalAmount: '40', originalCurrency: 'RON' }

  it('exports what was paid and imports it back', async () => {
    txFindMany.mockResolvedValue([{
      ...transit, ...paid, date: new Date('2026-12-20'), note: null, amount: -2740, fxRate: 1, fxAnchor: 'HUF',
      category: CATS[0], recurringRule: null, recurringRuleId: null, coversDueDate: null,
    }])
    const result = await exportTransactionsCsv({ all: true })
    if ('error' in result) throw new Error(result.error)
    expect(result.csv.split(/\r?\n/)[0]).toMatch(/,note,original_amount,original_currency$/)
    txFindMany.mockResolvedValue([])
    await importTransactions(result.csv)
    expect(txCreateMany.mock.calls[0][0].data[0]).toMatchObject({ amount: -2740, currency: 'HUF', originalAmount: 40, originalCurrency: 'RON' })
  })

  it.each(['40,', ',RON', '40,HUF', 'x,RON', '-1,RON'])('ignores an unusable pair (%s) and still imports the row', async (pair) => {
    await importTransactions(`date,description,amount,currency,type,category,original_amount,original_currency\n2026-12-20,Transit,6035,HUF,EXPENSE,Transport,${pair}`)
    expect(txCreateMany.mock.calls[0][0].data[0]).toMatchObject({ amount: -6035, originalAmount: null, originalCurrency: null })
  })

  it('keeps what was paid when the amount or currency is edited', async () => {
    await upsertTransaction({ ...transit, id: 'tx-1', amount: 2810 })
    await upsertTransaction({ ...transit, id: 'tx-1', amount: 7.5, currency: 'EUR' })
    for (const [{ data }] of txUpdate.mock.calls) {
      expect(data).not.toHaveProperty('originalAmount')
      expect(data).not.toHaveProperty('originalCurrency')
      expect(data.needsReview).toBe(false)
    }
    expect(txUpdate).toHaveBeenCalledTimes(2)
  })
})
