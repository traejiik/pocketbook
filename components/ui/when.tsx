'use client'

import { useSyncExternalStore } from 'react'
import { clock, dayAndTime, dayOf } from '@/lib/when'

const never = () => () => {}
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone
// The server does not know the reader's time zone, so it writes UTC and the browser corrects it.
const utc = () => 'UTC'

const SHOW = { both: dayAndTime, day: dayOf, time: (iso: string, _now: Date, zone: string) => clock(iso, zone) }

/** A moment in the reader's own time zone: 'today, 02:30'. */
export function When({ iso, show = 'both', capital = false }: { iso: string; show?: keyof typeof SHOW; capital?: boolean }) {
  const zone = useSyncExternalStore(never, here, utc)
  const text = SHOW[show](iso, new Date(), zone)
  return (
    <time dateTime={iso} className="tabular" suppressHydrationWarning>
      {capital ? text[0].toUpperCase() + text.slice(1) : text}
    </time>
  )
}
