'use client';

import { useState, type ReactNode, type Ref } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KIND_TEXT } from '@/components/finance/KindStrip';
import { groupAmountInput } from '@/lib/transactions/amount-input';
import type { CategoryKindName } from '@/lib/transactions/type';
import { cn } from '@/lib/utils';

export const SHEET_CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP'] as const;
export type SheetCurrency = (typeof SHEET_CURRENCIES)[number];

/**
 * The headline of the transaction and recurring sheets: sign, amount, currency,
 * with what it converts to (or leaves in a pot) stacked right under it. The
 * amount reads as a figure: grouped at rest, as typed while it has focus.
 */
export function AmountField({ id, kind, sign, value, onChange, currency, onCurrencyChange, inputRef, error, children }: {
  id: string;
  kind: CategoryKindName;
  sign: '+' | '−';
  /** As typed; `parseAmountInput` reads it. */
  value: string;
  onChange: (text: string) => void;
  currency: SheetCurrency;
  onCurrencyChange: (currency: SheetCurrency) => void;
  inputRef?: Ref<HTMLInputElement>;
  error?: string;
  /** Lines under the amount. */
  children?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const text = focused ? value : groupAmountInput(value);

  return (
    <div>
      <div className="flex items-center gap-2">
        <span aria-hidden className={cn('text-[40px] font-light leading-[52px]', KIND_TEXT[kind])}>{sign}</span>
        <input
          id={id}
          name="amount"
          ref={inputRef}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-label="Amount"
          aria-invalid={!!error}
          aria-describedby={cn(error && `${id}-error`, `${id}-lines`)}
          className={cn(
            'tabular h-[52px] min-w-0 flex-1 bg-transparent font-light tracking-[-0.02em] outline-hidden placeholder:text-muted-foreground',
            text.length > 11 ? 'text-[26px]' : text.length > 8 ? 'text-[34px]' : 'text-[44px]',
          )}
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={e => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
        />
        <Select value={currency} onValueChange={v => v && onCurrencyChange(v as SheetCurrency)}>
          <SelectTrigger aria-label="Currency" className="h-9! shrink-0 rounded-full pl-3 text-[13px] font-medium">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SHEET_CURRENCIES.map(c => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div id={`${id}-lines`} className="tabular text-[13px] leading-5 text-muted-foreground">{children}</div>
      {error && <p id={`${id}-error`} className="text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
