'use client'

import { useSyncExternalStore } from 'react'
import { todayIso } from '@/lib/format'

// The minute is for a page that stays in view over midnight. Nothing is drawn
// again until the day itself is another one.
function subscribe(check: () => void) {
  const timer = setInterval(check, 60_000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('pageshow', check)
  }
}

/** Today as `YYYY-MM-DD`: the server's day first, so the page loads as it was sent, then the browser's. */
export function useToday(serverToday: string): string {
  return useSyncExternalStore(subscribe, todayIso, () => serverToday)
}
