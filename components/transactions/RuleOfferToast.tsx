'use client';

import { Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** A category as a chip in its own colour (`Category.color`, data-driven). */
export function CategoryChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-px pl-[7px] pr-[9px] align-[1px] font-medium"
      style={{ backgroundColor: `${color}24` }}
    >
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {name}
    </span>
  );
}

/**
 * "File “merchant” under Category from now on?" after an edit moved a merchant
 * to another category. A Sonner custom toast with the shipped toast's surface
 * and 54px height. Below `md` it drops the icon, the "from now on" tail and
 * Not now (a toast is swiped away there) and lets a long merchant wrap.
 */
export function RuleOfferToast({
  merchant,
  category,
  onRemember,
  onDismiss,
}: {
  merchant: string;
  category: { name: string; color: string };
  onRemember: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex min-h-[54px] items-center gap-2.5 rounded-full border border-border bg-popover py-2.5 pl-5 pr-2.5 text-[13px] font-medium text-popover-foreground shadow-[0_4px_12px_rgba(0,0,0,0.1)] md:pl-4">
      <Wand2 aria-hidden className="hidden h-4 w-4 shrink-0 text-muted-foreground md:block" />
      <p className="min-w-0 text-left leading-[22px] md:whitespace-nowrap">
        File{' '}
        <span className="font-semibold md:inline-block md:max-w-[200px] md:truncate md:align-bottom">“{merchant}”</span>{' '}
        under <CategoryChip name={category.name} color={category.color} />
        <span className="hidden md:inline"> from now on?</span>
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="sm" className="hidden md:inline-flex" onClick={onDismiss}>
          Not now
        </Button>
        <Button size="lg" className="rounded-full md:h-8 md:px-3 md:text-[13px]" onClick={onRemember}>
          Remember
        </Button>
      </div>
    </div>
  );
}

/** The success line once the rule exists: “merchant” now files under Category. */
export function RuleSavedMessage({ pattern, category }: { pattern: string; category: { name: string; color: string } }) {
  return (
    <span>
      <span className="font-semibold">“{pattern}”</span> now files under{' '}
      <CategoryChip name={category.name} color={category.color} />
    </span>
  );
}
