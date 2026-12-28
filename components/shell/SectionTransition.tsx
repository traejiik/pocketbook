'use client';

import { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Sideways move between children of one section (Settings subpages). Links
 * tag the navigation `section-forward` / `section-back` via
 * `siblingTransitionTypes`; untagged changes (browser back) swap instantly.
 *
 * Top-level pages deliberately have no view transition. The browser covers the
 * whole page while one runs, so a second tab tap inside it was lost. A new page
 * arrives through its own `.motion-rise` instead.
 */
export function SectionTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition
      key={pathname}
      enter={{ 'section-forward': 'section-in-forward', 'section-back': 'section-in-back', default: 'none' }}
      exit={{ 'section-forward': 'section-out-forward', 'section-back': 'section-out-back', default: 'none' }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
