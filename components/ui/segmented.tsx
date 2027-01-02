'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { PICKER_OFF, PICKER_ON, PICKER_OPTION, PICKER_TRACK } from '@/components/ui/picker'
import { cn } from '@/lib/utils'

interface SegmentedOption<T extends string | number> {
  label: string
  value: T
  /** After the label. */
  mark?: ReactNode
}

interface SegmentedProps<T extends string | number> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  /** What the options are about, for screen readers. */
  label?: string
  disabled?: boolean
  /** `sm` (default) = 32px desktop pill; `lg` = 40px touch pill for tablet/mobile; `xl` = a 52px toolbar. */
  size?: 'sm' | 'lg' | 'xl'
  /** Stretch the control to fill its container with equal-width buttons. */
  fullWidth?: boolean
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className,
  label,
  disabled,
  size = 'sm',
  fullWidth = false,
}: SegmentedProps<T>) {
  const groupRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)

  // The selected pill is one shared element that slides between options, so a
  // change reads as movement rather than two buttons swapping backgrounds. It is
  // placed by writing to the DOM (no state, no extra render). Until the first
  // measurement the active button paints its own background, so server HTML and
  // no-JS render correctly; `data-ready` hands the job to the indicator, and
  // `data-animate` turns the slide on only after that first placement so the
  // pill never sweeps in from the left edge on mount.
  const activeIndex = options.findIndex((o) => o.value === value)
  useLayoutEffect(() => {
    const group = groupRef.current
    const indicator = indicatorRef.current
    if (!group || !indicator) return
    const place = () => {
      const btn = group.children[activeIndex + 1] as HTMLElement | undefined
      if (!btn) {
        delete group.dataset.ready
        return
      }
      indicator.style.width = `${btn.offsetWidth}px`
      indicator.style.transform = `translateX(${btn.offsetLeft}px)`
      group.dataset.ready = ''
    }
    place()
    const frame = requestAnimationFrame(() => {
      group.dataset.animate = ''
    })
    // Labels can reflow (font load, fullWidth resize), so keep the pill glued.
    const ro = new ResizeObserver(place)
    ro.observe(group)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [activeIndex])

  // `sm` keeps the canonical h-[26px] desktop sizing; `lg` is the 40px touch variant.
  const btnSize = size === 'xl' ? 'h-[46px] px-1.5 text-[13px] after:hidden md:px-[18px]'
    : size === 'lg' ? 'h-[34px] text-[12.5px]' : 'h-[26px] text-[12px]'
  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={label}
      className={cn(
        'segmented group/seg relative items-center',
        PICKER_TRACK,
        fullWidth ? 'flex w-full' : 'inline-flex',
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="segmented-indicator absolute left-0 top-[3px] bottom-[3px] rounded-full bg-card shadow-pb-1 opacity-0 group-data-[ready]/seg:opacity-100"
      />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            PICKER_OPTION,
            'relative z-[1] px-3 font-medium after:absolute after:inset-x-0 after:-inset-y-[9px] md:after:hidden',
            btnSize,
            fullWidth && 'flex-1',
            value === o.value
              ? cn(PICKER_ON, 'group-data-[ready]/seg:bg-transparent group-data-[ready]/seg:shadow-none')
              : PICKER_OFF,
          )}
        >
          {o.mark ? <span className="inline-flex items-center gap-1.5">{o.label}{o.mark}</span> : o.label}
        </button>
      ))}
    </div>
  )
}
