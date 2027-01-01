import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  findFirst: vi.fn(),
  snapshot: vi.fn(),
  answers: [] as string[],
  asked: [] as string[],
}))

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findFirst: mocks.findFirst }, aiInsight: { upsert: mocks.upsert } },
}))
vi.mock('@/lib/insights/data', () => ({ collectInsightSnapshot: mocks.snapshot }))
vi.mock('@/lib/insights/ollama', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/insights/ollama')>()),
  async *streamGenerate({ prompt }: { prompt: string }) {
    mocks.asked.push(prompt)
    const answer = mocks.answers.shift()
    if (answer === undefined) throw new Error('connection lost')
    for (const word of answer.match(/\s+|\S+/g) ?? []) yield { response: word, thinking: '', done: false }
    yield { response: '', thinking: '', done: true }
  },
}))

import { generateAndSaveInsight, prepareInsight, writeNote, type NoteEvent } from '@/lib/insights/generation'
import { january } from './fixtures/insight-august-2026'

const ollama = { ollamaUrl: 'http://ollama:11434', ollamaModel: 'm' }
let events: NoteEvent[]

async function finish(answers: string[]) {
  mocks.answers = answers
  return writeNote(await prepareInsight('2027-01-10'), ollama, (e) => events.push(e))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.asked = []
  events = []
  mocks.snapshot.mockResolvedValue(january)
  mocks.findFirst.mockResolvedValue({ id: 'user-1' })
  mocks.upsert.mockResolvedValue({ id: 'insight-1' })
})

describe('writeNote', () => {
  it('asks once per card, in order, showing each what came before', async () => {
    expect(await finish(['A.', 'B.', 'C.'])).toEqual(['A.', 'B.', 'C.'])
    expect(mocks.asked).toHaveLength(3)
    expect(mocks.asked[2]).toContain('"A."')
    expect(mocks.asked[2]).toContain('"B."')
    expect(events).toEqual([{ card: 0 }, { delta: 'A.' }, { card: 1 }, { delta: 'B.' }, { card: 2 }, { delta: 'C.' }])
  })

  it('makes one paragraph of a card, whatever the model did', async () => {
    expect(await finish(['A.\n\nMore.', 'B.\nAnd more.', 'C.'])).toEqual(['A. More.', 'B. And more.', 'C.'])
  })

  it('asks again for an empty card only', async () => {
    expect(await finish(['A.', '<think>hm', 'B.', 'C.'])).toEqual(['A.', 'B.', 'C.'])
    expect(events.filter((e) => 'card' in e)).toEqual([{ card: 0 }, { card: 1 }, { card: 1 }, { card: 2 }])
  })

  it('gives up when a card is empty twice', async () => {
    await expect(finish(['A.', '', ' \n '])).rejects.toThrow(/no text/i)
    expect(mocks.asked).toHaveLength(3)
  })

  it('does not ask again when the connection breaks', async () => {
    await expect(finish(['A.'])).rejects.toThrow('connection lost')
    expect(mocks.asked).toHaveLength(2)
  })

  it('leaves a plain note its paragraphs', async () => {
    mocks.snapshot.mockResolvedValue({ ...january, verdict: 'sparse' })
    expect(await finish(['A.\n\nB.'])).toEqual(['A.\n\nB.'])
    expect(mocks.asked).toHaveLength(1)
  })

  it('puts back the thousands grouping the model dropped', async () => {
    expect(await finish(['Groceries took 72100 Ft.', 'B.', 'C.'])).toEqual(['Groceries took 72 100 Ft.', 'B.', 'C.'])
  })
})

describe('generateAndSaveInsight', () => {
  const run = (answers: string[]) => {
    mocks.answers = answers
    return generateAndSaveInsight({ coversTo: '2027-01-10', ...ollama })
  }

  it('saves the texts with their facts, and clears feedback about the old ones', async () => {
    await expect(run(['A.', 'B.', 'C.'])).resolves.toEqual({ id: 'insight-1' })
    const { where, create, update } = mocks.upsert.mock.calls[0][0]
    expect(where).toEqual({ coversTo: new Date('2027-01-10T00:00:00Z') })
    expect(create).toMatchObject({ monthCovered: '2027-01', content: 'A.\n\nB.\n\nC.', modelUsed: 'm', facts: { v: 1, headline: { name: 'Groceries' } } })
    expect(update).toMatchObject({ content: 'A.\n\nB.\n\nC.', facts: { v: 1 }, feedback: null })
  })

  it('saves no facts with a plain note, clearing any it replaces', async () => {
    mocks.snapshot.mockResolvedValue({ ...january, prev: null })
    await run(['A.'])
    const { create, update } = mocks.upsert.mock.calls[0][0]
    expect(JSON.stringify(create.facts)).not.toContain('headline')
    expect(update).toHaveProperty('facts', create.facts)
  })

  // A thinking model once spent its budget on reasoning, and the empty text was saved
  // as a normal row: a heading with nothing under it.
  it.each([[['A.', '', '']], [['A.']], [['<think>never finished', '<think>again']]])('saves nothing when writing fails: %j', async (answers) => {
    await expect(run(answers)).rejects.toThrow()
    expect(mocks.upsert).not.toHaveBeenCalled()
  })
})
