'use client';

import { Wallet } from 'lucide-react';
import { NoteCard } from '@/components/finance/NoteCard';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Rows filed on a guess (a Wallet payment filed by past history, or left in
 * Uncategorised) or converted from another currency wait here for a look. The alert
 * shows only while the loaded month has some.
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
  /** The ledger shows only these rows. */
  active: boolean;
  onToggle: () => void;
  onMarkAll: () => void;
  pending?: boolean;
  className?: string;
}) {
  if (count === 0) return null;
  const rows = `${count} ${count === 1 ? 'transaction' : 'transactions'}`;
  return (
    <NoteCard
      className={className}
      actions={(
        <>
          {active && (
            <Button type="button" variant="secondary" onClick={onMarkAll} disabled={pending}>Mark all reviewed</Button>
          )}
          <Button type="button" variant="secondary" onClick={onToggle} aria-pressed={active}>{active ? 'Show all' : 'Review'}</Button>
        </>
      )}
    >
      <b className="font-semibold text-foreground">
        {active ? `Showing the ${rows} to review.` : `${rows} ${count === 1 ? 'needs' : 'need'} a review.`}
      </b>{' '}
      {active ? 'Open one to change it, or mark them all as fine.' : 'The category was guessed or the amount was converted.'}
    </NoteCard>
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
