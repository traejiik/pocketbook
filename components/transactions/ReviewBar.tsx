'use client';

import { Check, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Rows filed on a guess (plan 07: a Wallet payment filed by past history, or
 * left in Uncategorised) or converted from another currency wait here for a look. The bar shows only while the
 * loaded month has some. It sits under the controls row rather than inside it:
 * that row is one fixed 40px line on every tier and has no room on phones.
 */
export function ReviewBar({
  count,
  active,
  onToggle,
  onMarkAll,
  pending,
  className,
}: {
  count: number;
  active: boolean;
  onToggle: () => void;
  onMarkAll: () => void;
  pending?: boolean;
  className?: string;
}) {
  if (count === 0) return null;
  const label = `${count} to review`;
  return (
    <div
      className={cn(
        'flex items-center gap-2 min-h-11 md:min-h-10 pl-3.5 pr-1.5 rounded-[12px] border border-border/50 bg-card text-[12.5px]',
        className,
      )}
    >
      <ReviewDot />
      <span className="tabular">{label}</span>
      <span className="hidden sm:inline text-muted-foreground truncate">· guessed categories or converted amounts, check them</span>
      <span className="ml-auto flex items-center gap-1 shrink-0">
        {active && (
          <button
            type="button"
            onClick={onMarkAll}
            disabled={pending}
            className="inline-flex items-center gap-1.5 h-9 md:h-8 px-2.5 rounded-[9px] text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Check className="w-3.5 h-3.5" />
            Mark all reviewed
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={active}
          className={cn(
            'h-9 md:h-8 px-3 rounded-[9px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
            active ? 'bg-accent text-foreground' : 'text-primary hover:bg-accent',
          )}
        >
          {active ? 'Show all' : 'Review'}
        </button>
      </span>
    </div>
  );
}

/** The marker a row under review carries, beside its description. */
export function ReviewDot({ className }: { className?: string }) {
  return <span className={cn('size-1.5 rounded-full bg-warning shrink-0', className)} aria-hidden />;
}

/** Desktop/tablet marker for a row logged by the Apple Pay automation. */
export function WalletMark() {
  return (
    <span title="From Apple Pay" className="shrink-0 text-muted-foreground/70">
      <Wallet className="w-3 h-3" aria-label="From Apple Pay" />
    </span>
  );
}
