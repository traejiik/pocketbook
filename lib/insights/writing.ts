import type { StreamEvent } from '@/app/api/insights/stream/route'
import type { InsightFacts } from './facts'
import type { InsightNote } from './view'

/** A note as far as it has been written. */
export type Writing = {
  month: string
  coversTo: string
  facts: InsightFacts | null
  /** One for each text started. Words go to the last. */
  texts: string[]
}

export function writingAfter(writing: Writing | null, event: StreamEvent): Writing | null {
  if ('start' in event) {
    const { coversTo, facts } = event.start
    return { month: coversTo.slice(0, 7), coversTo, facts, texts: [] }
  }
  if (!writing) return null
  // Also sent when a text is asked for again, so it starts empty either way.
  if ('card' in event) return { ...writing, texts: [...writing.texts.slice(0, event.card), ''] }
  if ('delta' in event) return { ...writing, texts: [...writing.texts.slice(0, -1), (writing.texts.at(-1) ?? '') + event.delta] }
  return writing
}

/** The note as it was saved: its figures may have been repaired since they were streamed. */
export function savedNote({ month, coversTo, facts }: Writing, saved: { id: string; content: string }): InsightNote {
  return { ...saved, month, coversTo, facts, feedback: null }
}
