'use client'

import { useOptimistic, useTransition } from 'react'
import { notify } from '@/lib/ui-notify'

/**
 * A switch or choice that saves itself. It moves at once, and goes back with a message
 * when the save fails: the optimistic value only lasts as long as the save does. `failed`
 * is that message's title.
 */
export function useSaved<T>(saved: T, save: (next: T) => Promise<unknown>, failed: string): [T, (next: T) => void] {
  const [value, setValue] = useOptimistic(saved, (_, next: T) => next)
  const [, startTransition] = useTransition()
  return [value, (next) => startTransition(async () => {
    setValue(next)
    try {
      const result = await save(next)
      if (result && typeof result === 'object' && 'error' in result) notify.error(failed, { detail: String(result.error) })
    } catch {
      notify.error(failed, { detail: 'Try again.' })
    }
  })]
}
