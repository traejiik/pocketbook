'use client';

import { useEffect } from 'react';

const INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isInsideInput(el: Element | null): boolean {
  if (!el) return false;
  return INPUT_TAGS.has(el.tagName) || (el as HTMLElement).isContentEditable;
}

export function useGlobalKeys(handlers: Record<string, () => void>) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isInsideInput(document.activeElement)) return;
      // A sheet is open: a new entry would take the place of what is typed in it.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const handler = handlers[e.key];
      if (handler && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handler();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlers]);
}
