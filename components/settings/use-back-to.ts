'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

/** Back to Money once a change is saved, moving the way the back button does. */
export function useBackToMoney() {
  const router = useRouter();
  return useCallback(() => router.push('/settings/money', { transitionTypes: ['section-back'] }), [router]);
}
