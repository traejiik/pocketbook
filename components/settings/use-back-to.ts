'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

/** Back to a section once its page is done, moving the way the back button does. */
export function useBackTo(href: string) {
  const router = useRouter();
  return useCallback(() => router.push(href, { transitionTypes: ['section-back'] }), [router, href]);
}
