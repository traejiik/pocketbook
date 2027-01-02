import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/**
 * What the placeholders are made of. They repeat the real pages' own classes, so nothing
 * moves when the page lands. `tests/placeholders.test.ts` fails when a long class string
 * here is no longer on any page, which is the sign that the page has changed.
 */

type Tone = 'plain' | 'ink'

/** A row that stands for one of the page's own. The tests count these. */
export const ROW = { 'data-placeholder-row': '' }

export const nothing = () => {}

/** A line of text to come: `h` is the real line's height, and the bar sits in its middle. */
export function Line({ h, w, bar = 11, tone, className }: { h: number; w: number | string; bar?: number; tone?: Tone; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center', className)} style={{ height: h }}>
      <Skeleton tone={tone} className="max-w-full rounded-full" style={{ width: w, height: bar }} />
    </span>
  )
}

/** In place of a `BigAmount`: as tall as its digits, and standing on the same line. `--fig` is its size too. */
export function Figure({ em = 4.6, tone, className }: { em?: number; tone?: Tone; className?: string }) {
  return (
    <span className={cn('leading-none whitespace-nowrap', className)} style={{ fontSize: 'var(--fig)' }}>
      <Skeleton tone={tone} className="inline-block h-[0.74em] max-w-full rounded-[0.22em] align-baseline" style={{ width: `${em}em` }} />
    </span>
  )
}

/** A name over a smaller line, as in most lists. */
export function TwoLines({ top, sub, widths: [a, b] }: { top: number; sub: number; widths: [number, number] }) {
  return (
    <span className="block min-w-0 flex-1">
      <Line h={top} w={a} />
      <Line h={sub} w={b} bar={9} />
    </span>
  )
}

/** Widths that differ from row to row, the same ones every time. */
export const nameWidth = (i: number) => [104, 82, 118, 72, 96, 128, 88][i % 7]
export const lineWidth = (i: number) => [128, 142, 112, 134, 120][i % 5]
export const amountWidth = (i: number) => [72, 64, 78, 58, 70][i % 5]
