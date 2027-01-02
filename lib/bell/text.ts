import { dayKeyOf } from '@/lib/format'

/** When a message came, in the viewer's own days: "Now", "14:20", "Yesterday", "28 Dec". */
export function whenText(at: string, now: Date): string {
  const then = new Date(at)
  if (now.getTime() - then.getTime() < 60_000) return 'Now'
  if (dayKeyOf(then) === dayKeyOf(now)) return then.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKeyOf(then) === dayKeyOf(yesterday)) return 'Yesterday'
  return then.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', ...(then.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  })
}
