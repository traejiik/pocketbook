'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Trash2, Wand2, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/lib/ui-notify';

import { deleteTransaction, type TxInput } from '@/server-actions/transactions';
import { useTransactionSheet } from '@/components/providers/sheet-context';
import { useIsMobile } from '@/lib/hooks/use-is-mobile';
import { cn } from '@/lib/utils';
import { fmtOriginal, fmtOriginalRate } from '@/lib/foreign-currencies';
import { dayKeyOf, fmtAnchor, fmtDate, todayIso } from '@/lib/format';
import { addCycles, parseDateOnly, formatDateOnly, type Cadence } from '@/lib/recurring/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from '@/components/ui/sheet';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Segmented } from '@/components/ui/segmented';
import { TX_TYPES, isSavingsType, kindForType, signForType, type TxType } from '@/lib/transactions/type';
import { groupAmountInput, parseAmountInput } from '@/lib/transactions/amount-input';
import { potLine } from '@/lib/savings/pot-line';
import { NOTE_MAX } from '@/lib/transactions/note';
import { SHEET_RESOLVE_DELAY_MS, ruleOfferFor, sheetFiling, type RuleOffer } from '@/lib/categorise/sheet';

const formSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1, 'Description is required').max(200),
  note: z.string().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters`),
  amount: z.string().min(1, 'Amount is required'),
  currency: z.enum(['HUF', 'USD', 'EUR', 'GBP']),
  type: z.enum(TX_TYPES),
  categoryId: z.string().min(1, 'Select a category'),
  recurringRuleId: z.string().nullable(),
  logEarly: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

export interface SerializedCategory {
  id: string;
  name: string;
  color: string;
  kind: 'INCOME' | 'EXPENSE' | 'SAVINGS';
  /** Counts toward the running balance (`Category.includeInBalance`). */
  includeInBalance: boolean;
}

export interface SerializedRecurringRule {
  id: string;
  name: string;
  cycle: Cadence['cycle'];
  cycleInterval: number;
  kind: 'INCOME' | 'EXPENSE' | 'SAVINGS';
  /** `YYYY-MM-DD` — the occurrence an early log would settle. */
  nextDue: string;
  anchorDay: number | null;
  amount: number;
  currency: 'HUF' | 'USD' | 'EUR' | 'GBP';
  categoryId: string;
}

interface TransactionFormProps {
  categories: SerializedCategory[];
  recurringRules: SerializedRecurringRule[];
  fxRates: { USD: number; EUR: number; GBP: number };
  /**
   * Called by parent so it can dispatch optimistic update + server action together.
   * `ruleOffer` is set when an edit moved the transaction to another category and
   * no rule files its merchant there yet ("Always file … under …?").
   */
  onFormSubmit: (input: TxInput, category: SerializedCategory, extra: { ruleOffer: RuleOffer | null }) => void;
  deleteConfirmOpen: boolean;
  setDeleteConfirmOpen: (open: boolean) => void;
  anchorCurrency?: string;
}

const TYPE_OPTIONS = [
  { value: 'EXPENSE' as const, label: 'Expense', tone: 'expense' as const },
  { value: 'INCOME' as const, label: 'Income', tone: 'income' as const },
  { value: 'SAVINGS' as const, label: 'Savings', tone: 'savings' as const },
] as const;

const TONE_BG   = { expense: 'bg-expense',   income: 'bg-income',   savings: 'bg-savings'   } as const;
const TONE_TEXT = { expense: 'text-expense',  income: 'text-income', savings: 'text-savings'  } as const;

const ADD_LABEL = { EXPENSE: 'Add expense', INCOME: 'Add income', SAVINGS: 'Deposit', WITHDRAWAL: 'Withdraw' } as const;

const SAVINGS_DIRECTION = [
  { value: 'SAVINGS' as const, label: 'Deposit' },
  { value: 'WITHDRAWAL' as const, label: 'Withdraw' },
];

export function TransactionForm({
  categories,
  recurringRules,
  fxRates,
  onFormSubmit,
  deleteConfirmOpen,
  setDeleteConfirmOpen,
  anchorCurrency = 'HUF',
}: TransactionFormProps) {
  const { open, editingTx, newType, potBalances, resolver, close } = useTransactionSheet();
  const useBottomSheet = useIsMobile('(max-width: 1024px)', true);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      date: todayIso(),
      description: '',
      note: '',
      amount: '',
      currency: 'HUF',
      type: 'EXPENSE',
      categoryId: '',
      recurringRuleId: null,
      logEarly: false,
    },
  });

  // Auto-file (plan 03): a rule that matches the description selects its category
  // and says so; a history match only marks a chip. Both stop once you pick a chip
  // yourself, and neither touches an edit — its category is already a decision.
  const [categoryPicked, setCategoryPicked] = useState(false);
  const [autoFiled, setAutoFiled] = useState<{ categoryId: string; ruleId: string; pattern: string } | null>(null);
  const [suggestedId, setSuggestedId] = useState<string | null>(null);

  // Sync form values when the sheet opens or switches between add/edit
  useEffect(() => {
    setCategoryPicked(false);
    setAutoFiled(null);
    setSuggestedId(null);
    if (open && editingTx) {
      reset({
        date: editingTx.date,
        description: editingTx.description,
        note: editingTx.note ?? '',
        amount: Math.abs(editingTx.amount).toString(),
        currency: editingTx.currency as FormValues['currency'],
        type: editingTx.type,
        categoryId: editingTx.categoryId,
        recurringRuleId: editingTx.recurringRuleId,
        logEarly: editingTx.coversDueDate != null,
      });
    } else if (open && !editingTx) {
      reset({
        date: todayIso(),
        description: '',
        note: '',
        amount: '',
        currency: 'HUF',
        type: newType ?? 'EXPENSE',
        categoryId: '',
        recurringRuleId: null,
        logEarly: false,
      });
    }
  }, [open, editingTx, newType, reset]);

  // The selected chip can sit outside the visible part of the scrolling row, so
  // bring it into view when the sheet opens or the type changes the list.
  // State, not a ref: the sheet mounts its content after `open` flips, and the
  // scroll below has to run once the row is really there.
  const [categoryRow, setCategoryRow] = useState<HTMLDivElement | null>(null);

  const type = watch('type');
  const currency = watch('currency');
  const amtStr = watch('amount');
  const categoryId = watch('categoryId');
  const dateVal = watch('date');
  const descVal = watch('description');
  const recurringRuleId = watch('recurringRuleId');
  const logEarly = watch('logEarly');

  // The amount reads as a figure: grouped at rest, as typed while it has focus.
  const [amountFocused, setAmountFocused] = useState(false);
  const amountRef = useRef<HTMLInputElement | null>(null);
  const amountText = amountFocused ? amtStr : groupAmountInput(amtStr ?? '');

  // A withdrawal books against a savings pot, so the strip and the chips follow
  // the type's *kind*; Deposit / Withdraw is a second switch under Savings.
  const typeKind = kindForType(type);
  const isWithdrawal = type === 'WITHDRAWAL';
  const eligibleCategories = categories.filter(c => c.kind === typeKind);
  const eligibleKey = eligibleCategories.map(c => c.id).join(',');
  const eligibleIds = useMemo(() => new Set(eligibleKey ? eligibleKey.split(',') : []), [eligibleKey]);

  // Bring the selected pill into view in the one-line row (phones).
  useEffect(() => {
    const chip = categoryRow?.querySelector<HTMLElement>(`[data-category-chip="${categoryId}"]`);
    if (!categoryRow || !chip) return;
    const row = categoryRow.getBoundingClientRect();
    const pill = chip.getBoundingClientRect();
    categoryRow.scrollLeft += pill.left + pill.width / 2 - (row.left + row.width / 2);
  }, [categoryRow, type, categoryId]);

  // Reset categoryId when type changes to a kind that doesn't include current selection
  useEffect(() => {
    if (!eligibleCategories.find(c => c.id === categoryId)) {
      setValue('categoryId', eligibleCategories[0]?.id ?? '');
      // The pick belonged to the other kind, so auto-file may choose again.
      setCategoryPicked(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  // Debounced, so the selected chip does not jump while a word is half typed.
  useEffect(() => {
    if (!open || editingTx || categoryPicked) return;
    const timer = setTimeout(() => {
      const filing = sheetFiling(descVal ?? '', type, resolver, eligibleIds, false);
      setSuggestedId(filing.suggestedId);
      setAutoFiled(filing.apply);
      // Nothing was picked, so the category is either the default or a rule's
      // choice. When the rule stops matching, its choice goes too, rather than
      // staying behind for an entry it no longer describes.
      const fallback = eligibleIds.values().next().value ?? '';
      setValue('categoryId', filing.apply?.categoryId ?? fallback);
    }, SHEET_RESOLVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [open, editingTx, categoryPicked, descVal, type, resolver, eligibleIds, setValue]);

  function pickCategory(id: string) {
    setValue('categoryId', id);
    setCategoryPicked(true);
    setSuggestedId(null);
  }

  const eligibleRules = recurringRules.filter(r => r.kind === type);

  // An edited transaction that already settled an occurrence keeps that rule; one
  // with a plain link (generated by the sync, or linked before early logging
  // existed) keeps its link read-only. Only a new settlement picks a rule.
  const settledOn = editingTx?.coversDueDate ?? null;
  const plainLink = editingTx && !settledOn && editingTx.recurringRuleId ? editingTx.recurringRuleName ?? 'a recurring rule' : null;
  const pickedRule = recurringRuleId ? eligibleRules.find(r => r.id === recurringRuleId) ?? null : null;
  const earlyNote = (() => {
    if (!logEarly) return null;
    if (settledOn && dateVal > settledOn && dateVal !== editingTx?.date) {
      return { tone: 'warning' as const, text: `Choose a payment date on or before ${fmtDate(settledOn)}.` };
    }
    if (settledOn) return { tone: 'muted' as const, text: `Settles the ${fmtDate(settledOn)} ${editingTx?.recurringRuleName ?? ''} payment. Turn off to hand it back to the rule.` };
    if (!pickedRule) return null;
    const due = parseDateOnly(pickedRule.nextDue);
    const after = formatDateOnly(addCycles(pickedRule, due, 1));
    if (dateVal > pickedRule.nextDue) {
      return { tone: 'warning' as const, text: `Choose a payment date on or before ${fmtDate(pickedRule.nextDue)}.` };
    }
    return { tone: 'muted' as const, text: `Settles the ${fmtDate(pickedRule.nextDue)} payment · next due becomes ${fmtDate(after)}.` };
  })();

  function pickEarlyRule(id: string) {
    setValue('recurringRuleId', id);
    const rule = recurringRules.find(r => r.id === id);
    if (!rule) return;
    // Fill what is still empty from the rule; never overwrite what was typed.
    if (!amtStr) {
      setValue('amount', String(rule.amount));
      setValue('currency', rule.currency);
    }
    if (!descVal) setValue('description', rule.name);
    if (categories.some(c => c.id === rule.categoryId && c.kind === typeKind)) pickCategory(rule.categoryId);
  }

  const amtNum = parseAmountInput(amtStr);
  const rate =
    currency === 'USD' ? fxRates.USD
    : currency === 'EUR' ? fxRates.EUR
    : currency === 'GBP' ? fxRates.GBP
    : 1;

  // Pot balances are in the anchor. The client only has HUF rates, so the check
  // runs when the amount can be put in the anchor; the server always re-checks.
  const toAnchorAmount = (n: number, cur: string) =>
    cur === anchorCurrency ? n
    : anchorCurrency === 'HUF' ? n * (cur === 'USD' ? fxRates.USD : cur === 'EUR' ? fxRates.EUR : cur === 'GBP' ? fxRates.GBP : 1)
    : null;
  const anchorAmount = toAnchorAmount(amtNum, currency);
  const potName = eligibleCategories.find(c => c.id === categoryId)?.name ?? '';
  const pot = (() => {
    if (!isSavingsType(type) || !potName) return null;
    let available = potBalances[categoryId] ?? 0;
    // Editing: judge the pot as if this row were not there yet.
    if (editingTx && editingTx.categoryId === categoryId) {
      const own = toAnchorAmount(Math.abs(editingTx.amount), editingTx.currency);
      if (own !== null) available += editingTx.type === 'WITHDRAWAL' ? own : editingTx.type === 'SAVINGS' ? -own : 0;
    }
    return potLine({ type: isWithdrawal ? 'WITHDRAWAL' : 'SAVINGS', pot: potName, available, requested: anchorAmount });
  })();

  const today = todayIso();
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return dayKeyOf(d);
  })();
  const otherDay = dateVal !== today && dateVal !== yesterday;

  function onSubmit(values: FormValues) {
    const parsedAmount = parseAmountInput(values.amount);
    if (parsedAmount <= 0) {
      toast.error('Please enter a valid amount.');
      return;
    }
    const category = eligibleCategories.find(c => c.id === values.categoryId);
    if (!category) {
      toast.error('Please select a category.');
      return;
    }
    if (pot?.over) {
      toast.error(`${category.name} only holds ${fmtAnchor(pot.amount, anchorCurrency)}.`);
      return;
    }
    const withdrawing = values.type === 'WITHDRAWAL';
    const previewedRule = eligibleRules.find(rule => rule.id === values.recurringRuleId);
    const coveredDate = settledOn ?? previewedRule?.nextDue;
    if (!withdrawing && values.logEarly && coveredDate && values.date > coveredDate
      && (!settledOn || values.date !== editingTx?.date)) {
      toast.error(`Choose a payment date on or before ${fmtDate(coveredDate)}.`);
      return;
    }

    // A rule hit counts only when the saved category is still the rule's.
    const ruleHit = !editingTx && autoFiled && autoFiled.categoryId === values.categoryId ? autoFiled.ruleId : undefined;
    const ruleOffer = editingTx
      ? ruleOfferFor(editingTx, { description: values.description, type: values.type, categoryId: values.categoryId }, resolver)
      : null;

    onFormSubmit(
      {
        id: editingTx?.id,
        date: values.date,
        description: values.description,
        note: values.note,
        amount: parsedAmount,
        currency: values.currency,
        type: values.type,
        categoryId: values.categoryId,
        recurringRuleId: !withdrawing && (values.logEarly || plainLink) ? values.recurringRuleId || null : null,
        logEarly: !withdrawing && values.logEarly,
        expectedDueDate: !withdrawing && values.logEarly && !settledOn
          ? previewedRule?.nextDue : undefined,
        categoryRuleId: ruleHit,
      },
      category,
      { ruleOffer },
    );
    close();
  }

  async function handleDelete() {
    if (!editingTx) return;
    try {
      await deleteTransaction(editingTx.id);
      notify.success('Transaction deleted.');
      setDeleteConfirmOpen(false);
      close();
    } catch {
      toast.error('Failed to delete transaction.');
    }
  }

  const amountField = register('amount');

  return (
    <>
      <Sheet open={open} onOpenChange={o => { if (!o) close(); }}>
        <SheetContent
          side={useBottomSheet ? 'bottom' : 'right'}
          showCloseButton={false}
          // A new entry on desktop starts at the amount. On touch that would throw the
          // keyboard over the sheet, so focus stays where it lands by default.
          initialFocus={useBottomSheet || editingTx ? undefined : amountRef}
          className={cn(
            'w-full mx-auto flex flex-col gap-0 p-0 overflow-hidden',
            'max-h-[92dvh] max-w-[560px] !rounded-t-[24px]',
            'min-[1025px]:mx-0 min-[1025px]:h-full min-[1025px]:max-h-none min-[1025px]:!w-[420px] min-[1025px]:!max-w-[420px] min-[1025px]:!rounded-none',
          )}
        >
          <div className="flex justify-center pt-2.5 min-[1025px]:hidden">
            <div className="h-1.5 w-10 rounded-full bg-border" />
          </div>
          <SheetHeader className="flex-row items-center justify-between gap-2 py-1 pl-5 pr-2 min-[1025px]:pt-3">
            <SheetTitle className="text-[15px]">{editingTx ? 'Edit transaction' : 'New transaction'}</SheetTitle>
            <SheetClose render={<Button variant="ghost" className="size-11 p-0 text-muted-foreground" />}>
              <XIcon className="size-[18px]" />
              <span className="sr-only">Close</span>
            </SheetClose>
          </SheetHeader>

          {/* ⌘↵ handled via onKeyDown on the form element */}
          <form
            onSubmit={handleSubmit(onSubmit)}
            onKeyDown={e => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSubmit(onSubmit)();
              }
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 pt-1.5 pb-4 xl:space-y-4">

              {/* Type, and which way savings move */}
              <div className="space-y-1.5">
                <div role="group" aria-label="Type" className="grid grid-cols-3 gap-[3px] rounded-[11px] bg-secondary p-[3px]">
                  {TYPE_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={typeKind === o.value}
                      onClick={() => { if (typeKind !== o.value) setValue('type', o.value); }}
                      className={cn(
                        'h-10 xl:h-8 text-[13px] font-medium rounded-[8px] transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                        typeKind === o.value
                          ? `bg-card shadow-pb-1 ${TONE_TEXT[o.tone]}`
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className={cn('w-1.5 h-1.5 rounded-full', TONE_BG[o.tone])} />
                      {o.label}
                    </button>
                  ))}
                </div>
                {typeKind === 'SAVINGS' && (
                  <Segmented
                    size={useBottomSheet ? 'lg' : 'sm'}
                    fullWidth
                    options={SAVINGS_DIRECTION}
                    value={type as 'SAVINGS' | 'WITHDRAWAL'}
                    onChange={v => setValue('type', v)}
                  />
                )}
              </div>

              {/* Amount: the sheet's headline. What it converts to and what it leaves
                  in the pot stack right under it, in that order. */}
              <div>
                <div className="flex items-center gap-2">
                  <span aria-hidden className={cn('text-[40px] font-light leading-[52px]', TONE_TEXT[TYPE_OPTIONS.find(o => o.value === typeKind)!.tone])}>
                    {signForType(type) < 0 ? '−' : '+'}
                  </span>
                  <input
                    id="tx-amount"
                    name="amount"
                    ref={el => { amountField.ref(el); amountRef.current = el; }}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-label="Amount"
                    aria-invalid={!!errors.amount}
                    aria-describedby={cn(errors.amount && 'tx-amount-error', 'tx-amount-lines')}
                    className={cn(
                      'tabular h-[52px] min-w-0 flex-1 bg-transparent font-light tracking-[-0.02em] outline-hidden placeholder:text-muted-foreground',
                      (amountText?.length ?? 0) > 11 ? 'text-[26px]' : (amountText?.length ?? 0) > 8 ? 'text-[34px]' : 'text-[44px]',
                    )}
                    value={amountText ?? ''}
                    onFocus={() => setAmountFocused(true)}
                    onBlur={() => setAmountFocused(false)}
                    onChange={e => setValue('amount', e.target.value.replace(/[^0-9.,]/g, ''), { shouldValidate: !!errors.amount })}
                  />
                  <Select
                    value={currency}
                    onValueChange={v => v && setValue('currency', v as FormValues['currency'])}
                  >
                    <SelectTrigger aria-label="Currency" className="h-9! shrink-0 rounded-full pl-3 text-[13px] font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['HUF', 'EUR', 'USD', 'GBP'].map(c => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div id="tx-amount-lines" className="tabular text-[13px] leading-5 text-muted-foreground">
                  {/* From the stored amount, so it holds still while the amount is edited. */}
                  {editingTx?.original && (
                    <div>
                      Converted from <span className="text-foreground">{fmtOriginal(editingTx.original)}</span> at 1 {editingTx.original.currency} = {fmtOriginalRate(editingTx.amount, editingTx.original)} {editingTx.currency}
                    </div>
                  )}
                  {currency !== anchorCurrency && anchorAmount !== null && (
                    <div>
                      {amtNum > 0 && <><span className="text-foreground">≈ {fmtAnchor(anchorAmount, anchorCurrency)}</span> at </>}
                      1 {currency} = {rate.toFixed(2)} {anchorCurrency}
                    </div>
                  )}
                  {pot && (
                    <div role={pot.over ? 'alert' : undefined} className={pot.over ? 'text-destructive' : undefined}>
                      {pot.prefix}<span className={pot.over ? undefined : 'text-foreground'}>{fmtAnchor(pot.amount, anchorCurrency)}</span> {pot.text}
                    </div>
                  )}
                </div>
                {errors.amount && (
                  <p id="tx-amount-error" className="text-[11px] text-destructive">{errors.amount.message}</p>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Input
                  id="tx-description"
                  aria-label="Description"
                  placeholder="Description"
                  aria-invalid={!!errors.description}
                  aria-describedby={errors.description ? 'tx-description-error' : undefined}
                  className={cn('h-11 rounded-[12px] px-3.5 xl:h-10', errors.description && 'border-destructive')}
                  {...register('description')}
                  value={descVal}
                  onChange={e => setValue('description', e.target.value)}
                />
                {errors.description && (
                  <p id="tx-description-error" className="text-[11px] text-destructive">{errors.description.message}</p>
                )}
              </div>

              {/* Category pills */}
              <div className="space-y-1.5">
                {/* One horizontally scrolling row on phones — eleven chips wrap to four
                    rows otherwise, pushing the rest of the form off screen. From md
                    there is room to show them all at once. The pills are small, so
                    each one's tap area reaches 6px past it, into the row's padding. */}
                <div
                  ref={setCategoryRow}
                  role="group"
                  aria-label={isWithdrawal ? 'Withdraw from' : typeKind === 'SAVINGS' ? 'Deposit to' : 'Category'}
                  aria-describedby={errors.categoryId ? 'tx-category-error' : undefined}
                  className="flex gap-1.5 overflow-x-auto -mx-5 px-5 py-1.5 -my-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-x-visible md:mx-0 md:px-0"
                >
                  {eligibleCategories.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      data-category-chip={c.id}
                      aria-pressed={categoryId === c.id}
                      onClick={() => pickCategory(c.id)}
                      className={cn(
                        'relative inline-flex shrink-0 items-center gap-1.5 h-8 px-3 xl:h-7 xl:px-2.5 rounded-full border text-[12.5px] xl:text-[12px] transition-colors before:absolute before:inset-x-0 before:-inset-y-[7px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                        categoryId === c.id
                          ? 'border-ring/70 bg-ring/12 text-foreground'
                          : suggestedId === c.id
                            ? 'border-dashed border-ring/60 bg-transparent text-foreground'
                            : 'border-border bg-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{ background: c.color }}
                      />
                      {c.name}
                      {isWithdrawal && (
                        <span className="tabular text-muted-foreground">· {fmtAnchor(potBalances[c.id] ?? 0, anchorCurrency)}</span>
                      )}
                      {suggestedId === c.id && categoryId !== c.id && (
                        <span className="text-[10.5px] text-muted-foreground">· Suggested</span>
                      )}
                    </button>
                  ))}
                </div>
                {autoFiled && autoFiled.categoryId === categoryId && (
                  <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                    <Wand2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    Auto-filed by your rule for <span className="mono text-foreground">{autoFiled.pattern}</span>
                  </p>
                )}
                {errors.categoryId && (
                  <p id="tx-category-error" className="text-[11px] text-destructive">{errors.categoryId.message}</p>
                )}
              </div>

              {/* Date: most entries are today's or yesterday's, one tap each */}
              <div role="group" aria-label="Date" className="grid grid-cols-[1fr_1fr_1.35fr] gap-[3px] rounded-[11px] bg-secondary p-[3px]">
                {[{ label: 'Today', value: today }, { label: 'Yesterday', value: yesterday }].map(d => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={dateVal === d.value}
                    onClick={() => setValue('date', d.value)}
                    className={cn(
                      'h-10 xl:h-8 text-[13px] rounded-[8px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                      dateVal === d.value ? 'bg-card text-foreground shadow-pb-1' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {d.label}
                  </button>
                ))}
                <DatePicker
                  id="tx-date"
                  value={dateVal}
                  onChange={v => setValue('date', v)}
                  display={otherDay ? undefined : 'Pick a date'}
                  className={cn(
                    'h-10 xl:h-8 justify-center rounded-[8px] border-0 px-2 text-[13px] sm:text-[13px]',
                    otherDay ? 'bg-card dark:bg-card shadow-pb-1' : 'bg-transparent dark:bg-transparent text-muted-foreground hover:text-foreground',
                  )}
                />
              </div>

              {/* Note: free text for you, after the fields every entry needs. The
                  placeholder stands in for a label. Auto-filing reads the description only. */}
              <div className="space-y-1.5">
                <Textarea
                  id="tx-note"
                  aria-label="Note, optional"
                  maxLength={NOTE_MAX}
                  placeholder="Add a note (optional)"
                  aria-invalid={!!errors.note}
                  aria-describedby={errors.note ? 'tx-note-error' : undefined}
                  className="min-h-18 max-h-32 resize-none rounded-[12px] px-3.5 py-2.5 sm:text-[13.5px] focus-visible:ring-2 focus-visible:ring-ring/60"
                  {...register('note')}
                />
                {errors.note && (
                  <p id="tx-note-error" className="text-[11px] text-destructive">{errors.note.message}</p>
                )}
              </div>

              {/* Log recurring early — settle a rule's next payment before its due date.
                  Withdrawals never link to a rule, so it is hidden for them. */}
              {isWithdrawal ? null : plainLink ? (
                <div className="text-[12px] text-muted-foreground">
                  Linked to <span className="text-foreground">{plainLink}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="tx-log-early" className="text-[13px] font-medium text-foreground">Log recurring early</Label>
                      <div className="text-[12px] text-muted-foreground">
                        Counts as a rule&apos;s next payment
                      </div>
                    </div>
                    <Switch
                      id="tx-log-early"
                      checked={logEarly}
                      disabled={!settledOn && eligibleRules.length === 0}
                      onCheckedChange={(v) => {
                        setValue('logEarly', v);
                        if (!v && !settledOn) setValue('recurringRuleId', null);
                      }}
                    />
                  </div>
                  {logEarly && !settledOn && (
                    <Select value={recurringRuleId ?? ''} onValueChange={v => v && pickEarlyRule(v)}>
                      <SelectTrigger id="tx-recurring" aria-label="Recurring rule" className="h-9! w-full">
                        <SelectValue>{pickedRule ? `${pickedRule.name} · due ${fmtDate(pickedRule.nextDue, { short: true })}` : 'Pick a rule'}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {eligibleRules.map(r => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name} · due {fmtDate(r.nextDue, { short: true })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {earlyNote && (
                    <p className={cn('text-[11.5px]', earlyNote.tone === 'warning' ? 'text-warning' : 'text-muted-foreground')}>
                      {earlyNote.text}
                    </p>
                  )}
                  {!settledOn && eligibleRules.length === 0 && (
                    <p className="text-[11.5px] text-muted-foreground">No active {type.toLowerCase()} rules.</p>
                  )}
                </div>
              )}

            </div>

            {/* Footer: stays put while the fields scroll */}
            <div className="flex shrink-0 gap-2.5 border-t border-border pt-3 pl-[max(env(safe-area-inset-left),1.25rem)] pr-[max(env(safe-area-inset-right),1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
              {editingTx && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Delete this transaction"
                  title="Delete"
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="-ml-2.5 h-12 w-10 shrink-0 p-0 text-destructive hover:bg-transparent hover:text-destructive/75 dark:hover:bg-transparent xl:h-10"
                >
                  <Trash2 className="size-[18px]" />
                </Button>
              )}
              <Button type="submit" disabled={!!pot?.over} className="h-12 flex-1 rounded-[12px] text-[15px] xl:h-10 xl:text-sm">
                {editingTx ? 'Save changes'
                  : isSavingsType(type) && amtNum > 0 ? `${ADD_LABEL[type]} ${fmtAnchor(amtNum, currency)}`
                  : ADD_LABEL[type]}
                <span aria-hidden className="hidden text-[13px] opacity-75 min-[1025px]:inline">⌘↵</span>
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Delete this transaction?</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
