'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'

/** How much of a top may still show when the bar lets go of its colour: its empty end. */
const REST = 40
/** The bar's fade to the page's colour, as in `globals.css` ("Coloured tops"). */
const FADE = 240
/** Time between two looks at the bar's colour while it changes. */
const STEP = 60

const BARS = '.shell-bar, .shell-bar-phone'

/** What a bar ending at `under` looks like over the page's top: how far down its gradient, or past it. */
export function barOver(top: { top: number; height: number } | null, under: number): { mix: number; past: boolean } {
  if (!top || top.height === 0) return { mix: 0, past: false }
  const scrolled = Math.max(0, under - top.top)
  return { mix: Math.min(100, Math.round((scrolled / top.height) * 1000) / 10), past: top.height - scrolled <= REST }
}

const phoneColour = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
const shownBar = () => [...document.querySelectorAll<HTMLElement>(BARS)].find((bar) => bar.offsetHeight > 0)

let painting = 0
let following = 0
let fadeEnds = 0
let sent = ''
let sentAt = 0

function paint() {
  painting = 0
  const bar = shownBar()
  if (!bar) return
  const top = document.querySelector('[data-top]')
  const { mix, past } = barOver(top?.getBoundingClientRect() ?? null, bar.getBoundingClientRect().bottom)
  if (top && past !== bar.hasAttribute('data-past')) {
    // Only this step is timed. While the top is under the bar, the scroll itself is the fade.
    bar.setAttribute('data-fade', '')
    fadeEnds = performance.now() + FADE
  }
  bar.toggleAttribute('data-past', past)
  bar.style.setProperty('--bar-mix', `${mix}%`)
  if (!following) following = requestAnimationFrame(follow)
}

/** Passes the bar's colour on to the phone until both are the same. */
function follow() {
  following = 0
  const bar = shownBar()
  if (!bar) return
  const now = performance.now()
  if (now >= fadeEnds) bar.removeAttribute('data-fade')
  const colour = getComputedStyle(bar).backgroundColor
  // A new page brings the tag back to its first colour.
  const meta = phoneColour()
  if (meta && meta.content !== sent) sent = ''
  if (colour !== sent && now - sentAt >= STEP) {
    sent = colour
    sentAt = now
    tellPhone(colour)
  }
  if (colour !== sent || bar.hasAttribute('data-fade')) following = requestAnimationFrame(follow)
}

/**
 * Android and iOS up to 18 read `theme-color`. Later iOS copies the background of what is
 * fixed at the top of the page, but looks only when something fixed comes or goes. So a
 * strip in the bar's own colour, no taller than its padding, is there for two frames.
 */
function tellPhone(colour: string) {
  const meta = phoneColour()
  if (meta) meta.content = colour
  if (!CSS.supports('-webkit-touch-callout', 'none')) return
  const strip = document.createElement('div')
  strip.setAttribute('aria-hidden', 'true')
  strip.style.cssText = 'position:fixed;inset:0 0 auto;height:12px;z-index:30;pointer-events:none'
  strip.style.backgroundColor = colour
  document.body.append(strip)
  requestAnimationFrame(() => requestAnimationFrame(() => strip.remove()))
}

function schedule() {
  if (!painting) painting = requestAnimationFrame(paint)
}

/**
 * Keeps the header on the colour of the page's top as it scrolls, and the phone's status bar
 * on the header's. Runs again when the theme or `change` does, and when the caller leaves.
 */
export function useThemeColor(change?: unknown) {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    // The theme's class lands after this effect, so the colours are read a frame later.
    schedule()
    // Phones scroll the document and wider screens scroll <main>; capturing hears both.
    const options = { capture: true, passive: true }
    document.addEventListener('scroll', schedule, options)
    return () => {
      document.removeEventListener('scroll', schedule, options)
      schedule()
    }
  }, [resolvedTheme, change])
}
