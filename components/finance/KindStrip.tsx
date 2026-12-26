'use client';

import { cn } from '@/lib/utils';
import type { CategoryKindName } from '@/lib/transactions/type';

const KINDS = [
  { value: 'EXPENSE', label: 'Expense', dot: 'bg-expense' },
  { value: 'INCOME', label: 'Income', dot: 'bg-income' },
  { value: 'SAVINGS', label: 'Savings', dot: 'bg-savings' },
] as const;

export const KIND_TEXT: Record<CategoryKindName, string> = {
  EXPENSE: 'text-expense',
  INCOME: 'text-income',
  SAVINGS: 'text-savings',
};

/** Expense | Income | Savings, first in the transaction sheet and the category form. */
export function KindStrip({ label, value, onChange }: {
  /** What the strip chooses, for assistive tech: it has no visible label. */
  label: string;
  value: CategoryKindName;
  onChange: (kind: CategoryKindName) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-[3px] rounded-[11px] bg-secondary p-[3px]">
      {KINDS.map((k) => (
        <button
          key={k.value}
          type="button"
          aria-pressed={value === k.value}
          onClick={() => onChange(k.value)}
          className={cn(
            'h-10 xl:h-8 text-[13px] font-medium rounded-[8px] transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
            value === k.value
              ? `bg-card shadow-pb-1 ${KIND_TEXT[k.value]}`
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className={cn('w-1.5 h-1.5 rounded-full', k.dot)} />
          {k.label}
        </button>
      ))}
    </div>
  );
}
