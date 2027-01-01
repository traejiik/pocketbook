'use client';

import { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

/**
 * The move between Settings pages. Links tag theirs: `section-open` from the list,
 * `section-forward` to a sub page, `section-back` from one. Untagged changes, such as
 * the browser's own back, swap instantly.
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
      enter={{ 'section-open': 'section-in-open', 'section-forward': 'section-in-forward', 'section-back': 'section-in-back', default: 'none' }}
      exit={{ 'section-open': 'section-out-open', 'section-forward': 'section-out-forward', 'section-back': 'section-out-back', default: 'none' }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
