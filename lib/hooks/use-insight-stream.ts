'use client'

import { useEffect, useRef, useState } from 'react'
import type { StreamEvent } from '@/app/api/insights/stream/route'
import type { InsightNote } from '@/lib/insights/view'
import { savedNote, writingAfter, type Writing } from '@/lib/insights/writing'

/**
 * Why there is no new note: Ollama failed, nothing was started, or this page lost the
 * connection. In the last case the server still finishes the note and saves it.
 */
export type WritingProblem = 'ollama' | 'unreachable' | 'dropped'

/** Writes one note at a time and hands it over once it is saved. */
export function useInsightStream(onSaved: (note: InsightNote) => void) {
  const [writing, setWriting] = useState<Writing | null>(null)
  /** From the press, which is a moment before there is anything to show. */
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<WritingProblem | null>(null)
  const source = useRef<EventSource | null>(null)

  useEffect(() => () => {
    source.current?.close()
    source.current = null
  }, [])

  function write(month: string) {
    if (source.current) return
    const stream = new EventSource(`/api/insights/stream?month=${month}`)
    source.current = stream
    setBusy(true)
    setProblem(null)
    let note: Writing | null = null

    function end(why: WritingProblem | null) {
      stream.close()
      source.current = null
      setBusy(false)
      setWriting(null)
      setProblem(why)
    }

    stream.onmessage = (message) => {
      const data: StreamEvent = JSON.parse(message.data)
      if ('error' in data) return end('ollama')
      if ('saved' in data) {
        end(null)
        if (note) onSaved(savedNote(note, data.saved))
        return
      }
      note = writingAfter(note, data)
      setWriting(note)
    }
    // Left open, it would connect again by itself and start a second note.
    stream.onerror = () => end(note ? 'dropped' : 'unreachable')
  }

  return { writing, busy, problem, write, clearProblem: () => setProblem(null) }
}
