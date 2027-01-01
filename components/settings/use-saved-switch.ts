'use client'

import { useOptimistic, useTransition } from 'react'
import { notify } from '@/lib/ui-notify'

/**
 * A switch that saves itself. It moves at once, and goes back with a message when the
 * save fails: the optimistic value only lasts as long as the save does.
 */
export function useSavedSwitch(saved: boolean, save: (on: boolean) => Promise<unknown>): [boolean, (on: boolean) => void] {
  const [on, setOn] = useOptimistic(saved)
  const [, startTransition] = useTransition()
  return [on, (next) => startTransition(async () => {
    setOn(next)
    try {
      const result = await save(next)
      if (result && typeof result === 'object' && 'error' in result) notify.error(String(result.error))
    } catch {
      notify.error('Could not save that. Try again.')
    }
  })]
}
