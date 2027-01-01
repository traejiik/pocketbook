'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'

/** What a phone paints around the page: the colour of its top, or of the page without one. */
function syncThemeColor() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const bar = document.querySelector('.shell-bar-phone')
  if (!meta || !bar) return
  const from = document.querySelector('[data-top]') ? bar : document.body
  meta.content = getComputedStyle(from).backgroundColor
}

/**
 * Keeps `<meta name="theme-color">` on the colour the page starts with, so the phone's own
 * bar continues it. Runs again when the theme or `change` does, and when the caller leaves.
 */
export function useThemeColor(change?: unknown) {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    // The theme's class lands after this effect, so read the colours a frame later.
    const frame = requestAnimationFrame(syncThemeColor)
    return () => {
      cancelAnimationFrame(frame)
      requestAnimationFrame(syncThemeColor)
    }
  }, [resolvedTheme, change])
}
