'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Category choice in the transaction and recurring sheets. One horizontally
 * scrolling row on phones — eleven chips wrap to four rows otherwise, pushing the
 * rest of the form off screen. From md there is room to show them all at once. The
 * pills are small, so each one's tap area reaches 7px past it, into the row's padding.
 */
export function CategoryPills<C extends { id: string; name: string; color: string }>({
  label, categories, value, onPick, suggestedId, extra, errorId,
}: {
  /** What the row chooses, for assistive tech: it has no visible label. */
  label: string;
  categories: C[];
  value: string;
  onPick: (id: string) => void;
  /** Marked, not selected. */
  suggestedId?: string | null;
  /** Shown after a pill's name. */
  extra?: (category: C) => ReactNode;
  errorId?: string;
}) {
  // State, not a ref: the sheet mounts its content after it opens, and the scroll
  // below has to run once the row is really there.
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const ids = categories.map(c => c.id).join(',');

  // The selected pill can sit outside the visible part of the one-line row.
  useEffect(() => {
    const pill = row?.querySelector<HTMLElement>(`[data-category-chip="${value}"]`);
    if (!row || !pill) return;
    const rowBox = row.getBoundingClientRect();
    const pillBox = pill.getBoundingClientRect();
    row.scrollBy({ left: pillBox.left + pillBox.width / 2 - (rowBox.left + rowBox.width / 2), behavior: 'instant' });
  }, [row, ids, value]);

  return (
    <div
      ref={setRow}
      role="group"
      aria-label={label}
      aria-describedby={errorId}
      className="flex gap-1.5 overflow-x-auto -mx-5 px-5 py-1.5 -my-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-x-visible md:mx-0 md:px-0"
    >
      {categories.map(c => (
        <button
          key={c.id}
          type="button"
          data-category-chip={c.id}
          aria-pressed={value === c.id}
          onClick={() => onPick(c.id)}
          className={cn(
            'relative inline-flex shrink-0 items-center gap-1.5 h-8 px-3 xl:h-7 xl:px-2.5 rounded-full border text-[12.5px] xl:text-[12px] transition-colors before:absolute before:inset-x-0 before:-inset-y-[7px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
            value === c.id
              ? 'border-ring/70 bg-ring/12 text-foreground'
              : suggestedId === c.id
                ? 'border-dashed border-ring/60 bg-transparent text-foreground'
                : 'border-border bg-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="size-1.5 rounded-full shrink-0" style={{ background: c.color }} />
          {c.name}
          {extra?.(c)}
          {suggestedId === c.id && value !== c.id && (
            <span className="text-[10.5px] text-muted-foreground">· Suggested</span>
          )}
        </button>
      ))}
    </div>
  );
}
