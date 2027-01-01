import type { CSSProperties, ReactNode } from 'react'
import { readableOn } from '@/lib/colors'
import type { Advice } from '@/lib/insights/view'

// The light and the dark part of each picture, the same way round in both themes.
const LIGHT = 'fill-card dark:fill-foreground'
const DARK = 'fill-foreground dark:fill-background'
const TONE = 'fill-(--tone)'

/** The advice as a picture, in the category's colour. It says nothing the title does not. */
export function AdvicePicture({ picture, color, day }: { picture: Advice['picture']; color: string | null; day: string | null }) {
  const onTone = color?.startsWith('#') && readableOn(color) === 'light' ? 'stroke-card dark:stroke-foreground' : 'stroke-foreground dark:stroke-background'

  const drawn: Record<Advice['picture'], ReactNode> = {
    watch: (
      <>
        <path d="M16 60Q100-28 184 60Q100 148 16 60Z" className={`${LIGHT} stroke-card dark:stroke-foreground`} strokeWidth="8" strokeLinejoin="round" />
        <circle cx="100" cy="60" r="31" className={TONE} />
        <circle cx="100" cy="60" r="14" className={DARK} />
        <circle cx="111" cy="49" r="5.5" className={LIGHT} />
      </>
    ),
    leave: (
      <>
        <path d="M58 16a8 8 0 0 1 8-8h60a8 8 0 0 1 8 8v92l-9.5-8-9.5 8-9.5-8-9.5 8-9.5-8-9.5 8-9.5-8-9.5 8z" className={LIGHT} />
        <g className={DARK} opacity=".2">
          <rect x="72" y="25" width="34" height="7" rx="3.5" />
          <rect x="72" y="41" width="48" height="7" rx="3.5" />
          <rect x="72" y="57" width="30" height="7" rx="3.5" />
        </g>
        <circle cx="136" cy="80" r="24" className={TONE} />
        <path d="M125 81l8 8 15-17" fill="none" className={onTone} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    renewal: (
      <>
        <rect x="50" y="14" width="100" height="98" rx="16" className={LIGHT} />
        <path d="M50 30a16 16 0 0 1 16-16h68a16 16 0 0 1 16 16v12H50z" className={TONE} />
        <rect x="73" y="5" width="8" height="20" rx="4" className={DARK} />
        <rect x="119" y="5" width="8" height="20" rx="4" className={DARK} />
        <text x="100" y="93" textAnchor="middle" className={`tabular text-[46px] font-semibold tracking-[-0.04em] ${DARK}`}>{day}</text>
      </>
    ),
    level: (
      <>
        <rect x="10" y="32" width="180" height="56" rx="18" className={TONE} />
        <rect x="54" y="43" width="92" height="34" rx="17" className={LIGHT} />
        <circle cx="100" cy="60" r="11" className={TONE} />
        <path d="M83 43v34M117 43v34" className="stroke-foreground dark:stroke-background" strokeWidth="3" opacity=".4" />
      </>
    ),
    // Income above, expenses below. What is left of the lower bar is the category's.
    over: (
      <>
        <rect x="14" y="20" width="126" height="34" rx="12" className={LIGHT} />
        <rect x="14" y="66" width="172" height="34" rx="12" className={TONE} />
        <path d="M26 66h114v34H26a12 12 0 0 1-12-12V78a12 12 0 0 1 12-12z" className={LIGHT} />
        <path d="M140 10v100" className="stroke-foreground dark:stroke-background" strokeWidth="3" strokeDasharray="5 6" opacity=".45" />
      </>
    ),
    tight: (
      <>
        <rect x="14" y="20" width="172" height="34" rx="12" className={LIGHT} />
        <rect x="14" y="66" width="164" height="34" rx="12" className={TONE} />
        <path d="M26 66h94v34H26a12 12 0 0 1-12-12V78a12 12 0 0 1 12-12z" className={LIGHT} />
        <path d="M186 10v100" className="stroke-foreground dark:stroke-background" strokeWidth="3" strokeDasharray="5 6" opacity=".45" />
      </>
    ),
  }

  return (
    <div
      aria-hidden="true"
      style={{ '--tone': color ?? 'hsl(var(--primary))' } as CSSProperties}
      className="flex min-h-0 items-center justify-center overflow-hidden rounded-[20px] bg-[color-mix(in_srgb,var(--tone)_44%,hsl(var(--card)))] transition-colors duration-250 dark:bg-[color-mix(in_srgb,var(--tone)_24%,hsl(var(--card)))]"
    >
      <svg
        key={`${picture}${day}`}
        viewBox="0 0 200 120"
        className="motion-settle block h-[calc(100%-24px)] max-w-[calc(100%-32px)] drop-shadow-[0_1px_2px_hsl(var(--foreground)/0.45)] wide:h-[calc(100%-36px)] dark:drop-shadow-none"
      >
        {drawn[picture]}
      </svg>
    </div>
  )
}
