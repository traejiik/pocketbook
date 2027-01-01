import { fmtAnchor } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * A headline figure with a small currency. Its size comes from `--fig`, set by the caller
 * for each width; a long figure shrinks from there, so eight digits or cents never run
 * into what is beside it.
 */
export function BigAmount({ value, anchor, sign, className }: {
  value: number
  anchor: string
  /** In front of the figure instead of the value's own minus. */
  sign?: React.ReactNode
  className?: string
}) {
  const text = fmtAnchor(sign === undefined ? value : Math.abs(value), anchor)
  const forint = anchor === 'HUF'
  const figure = forint ? text.replace(/\sFt$/, '') : text
  const length = figure.length + (forint ? 1.5 : 0) + (sign ? 1 : 0)
  return (
    <span
      className={cn('tabular whitespace-nowrap font-medium leading-none tracking-[-0.045em]', className)}
      style={{ fontSize: `calc(var(--fig) * ${Math.min(1, 11 / length).toFixed(3)})` }}
    >
      {sign}
      {figure}
      {forint && <span className="text-[0.42em] font-normal tracking-normal opacity-70">{'\u00a0'}Ft</span>}
    </span>
  )
}
