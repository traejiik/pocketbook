const DAY = 86_400_000

const parts = (at: Date, timeZone: string) => {
  const found = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at)
  return Object.fromEntries(found.map((p) => [p.type, p.value])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>
}

/** The civil day as a number, so two days can be subtracted whatever the clocks did between them. */
const dayNumber = (at: Date, timeZone: string) => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone }).format(at).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY
}

/** 'today', 'yesterday', 'tomorrow', or the date. The year shows once it is half a year away. */
export function dayOf(iso: string, now: Date, timeZone: string): string {
  const at = new Date(iso)
  const ago = dayNumber(now, timeZone) - dayNumber(at, timeZone)
  if (ago === 0) return 'today'
  if (ago === 1) return 'yesterday'
  if (ago === -1) return 'tomorrow'
  const { day, month, year } = parts(at, timeZone)
  return `${day} ${month}${Math.abs(ago) > 182 ? ` ${year}` : ''}`
}

/** 'today, 02:30' */
export function dayAndTime(iso: string, now: Date, timeZone: string): string {
  return `${dayOf(iso, now, timeZone)}, ${clock(iso, timeZone)}`
}

/** '02:30' */
export function clock(iso: string, timeZone: string): string {
  const { hour, minute } = parts(new Date(iso), timeZone)
  return `${hour}:${minute}`
}
