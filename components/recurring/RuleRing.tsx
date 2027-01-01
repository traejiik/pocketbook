import type { ReactNode } from 'react'
import type { Ring } from '@/lib/recurring/overview'
import { cn } from '@/lib/utils'

/** A ring in the category's colour, as full as `fill`. Its size comes from the class. */
export function RuleRing({ fill, color, width = 10, className, children }: {
  fill: number
  color: string
  /** Of the ring's own 100 units. */
  width?: number
  className?: string
  children?: ReactNode
}) {
  const circle = { cx: 50, cy: 50, r: 50 - width / 2, fill: 'none', strokeWidth: width }
  return (
    <span className={cn('relative block shrink-0', className)}>
      <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 size-full">
        <circle {...circle} className="stroke-foreground/13" />
        <circle
          {...circle}
          stroke={color}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${(fill * 100).toFixed(1)} 100`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
    </span>
  )
}

/** The ring in a list, 36 to 68px: only what it counts, sized to fit inside. */
export function SmallRing({ ring, color, size }: { ring: Ring; color: string; size: number }) {
  // "Today" is too wide for the smallest ring, and the line beside it says it anyway.
  const text = size < 44 && ring.value === 'Today' ? '0' : ring.value
  const font = Math.max(9, Math.min(17, (size * 0.72) / (text.length * 0.58)))
  return (
    <span style={{ width: size, height: size }} className="block shrink-0">
      <RuleRing fill={ring.fill} color={color} className="size-full">
        <b className={cn('tabular font-semibold tracking-[-0.03em]', ring.soon && 'text-warning-ink')} style={{ fontSize: font }}>{text}</b>
      </RuleRing>
    </span>
  )
}
