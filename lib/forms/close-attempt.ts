/** What a sheet can ask before it does something that cannot be taken back. */
export type Question = 'delete' | 'discard'

/**
 * What a way of closing a sheet does: `close` it, `ask` about unsaved input, go `back`
 * from an open question to the form, or `stay` while a write runs, so that its late
 * answer cannot close a sheet opened since.
 *
 * `reason` is Base UI's. `close-watcher` is Android's Back.
 */
export function closeAttempt({ reason, asking, dirty, busy }: {
  reason: string
  asking: Question | null
  dirty: boolean
  busy: boolean
}): 'close' | 'ask' | 'back' | 'stay' {
  if (busy) return 'stay'
  if (asking && (reason === 'escape-key' || reason === 'close-watcher')) return 'back'
  return dirty ? 'ask' : 'close'
}
