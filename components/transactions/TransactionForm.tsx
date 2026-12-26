'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckIcon, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/lib/ui-notify';

import { deleteTransaction, type TxInput } from '@/server-actions/transactions';
import { useTransactionSheet } from '@/components/providers/sheet-context';
import { useIsMobile } from '@/lib/hooks/use-is-mobile';
import { cn } from '@/lib/utils';
import { fmtAnchor, fmtDate, todayIso } from '@/lib/format';
import { addCycles, parseDateOnly, formatDateOnly, type Cadence } from '@/lib/recurring/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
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
import { TX_TYPES, kindForType, type TxType } from '@/lib/transactions/type';
import { NOTE_MAX } from '@/lib/transactions/note';
import { SHEET_RESOLVE_DELAY_MS, ruleOfferFor, sheetFiling, type RuleOffer } from '@/lib/categorise/sheet';

const formSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1, 'Description is required').max(200),
  amount: z.string().min(1, 'Amount is required'),
  currency: z.enum(['HUF', 'USD', 'EUR', 'GBP']),
  note: z.string().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters`),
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
  const categoryRowRef = useRef<HTMLDivElement>(null);

  const type = watch('type');
  const currency = watch('currency');
  const amtStr = watch('amount');
  const categoryId = watch('categoryId');
  const dateVal = watch('date');
  const descVal = watch('description');
  const recurringRuleId = watch('recurringRuleId');
  const logEarly = watch('logEarly');

  // A withdrawal books against a savings pot, so the strip and the chips follow
  // the type's *kind*; Deposit / Withdraw is a second switch under Savings.
  const typeKind = kindForType(type);
  const isWithdrawal = type === 'WITHDRAWAL';
  const eligibleCategories = categories.filter(c => c.kind === typeKind);
  const eligibleKey = eligibleCategories.map(c => c.id).join(',');
  const eligibleIds = useMemo(() => new Set(eligibleKey ? eligibleKey.split(',') : []), [eligibleKey]);

  useEffect(() => {
    if (!open) return;
    const row = categoryRowRef.current;
    const chip = row?.querySelector<HTMLElement>(`[data-category-chip="${categoryId}"]`);
    chip?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [open, type, categoryId]);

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

  const amtNum = parseFloat(amtStr?.replace(',', '.') ?? '0') || 0;
  const rate =
    currency === 'USD' ? fxRates.USD
    : currency === 'EUR' ? fxRates.EUR
    : currency === 'GBP' ? fxRates.GBP
    : 1;
  const hufEquiv = amtNum * rate;

  // Pot balances are in the anchor. The client only has HUF rates, so the check
  // runs when the amount can be put in the anchor; the server always re-checks.
  const toAnchorAmount = (n: number, cur: string) =>
    cur === anchorCurrency ? n
    : anchorCurrency === 'HUF' ? n * (cur === 'USD' ? fxRates.USD : cur === 'EUR' ? fxRates.EUR : cur === 'GBP' ? fxRates.GBP : 1)
    : null;
  const withdrawal = (() => {
    if (!isWithdrawal || !categoryId) return null;
    let available = potBalances[categoryId] ?? 0;
    // Editing: judge the pot as if this row were not there yet.
    if (editingTx && editingTx.categoryId === categoryId) {
      const own = toAnchorAmount(Math.abs(editingTx.amount), editingTx.currency);
      if (own !== null) available += editingTx.type === 'WITHDRAWAL' ? own : editingTx.type === 'SAVINGS' ? -own : 0;
    }
    const requested = toAnchorAmount(amtNum, currency);
    const over = requested !== null && requested > available + 0.5;
    return { available, after: requested === null ? null : available - requested, over };
  })();
  const potName = eligibleCategories.find(c => c.id === categoryId)?.name ?? '';

  function onSubmit(values: FormValues) {
    const parsedAmount = parseFloat(values.amount.replace(',', '.'));
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.error('Please enter a valid amount.');
      return;
    }
    const category = eligibleCategories.find(c => c.id === values.categoryId);
    if (!category) {
      toast.error('Please select a category.');
      return;
    }
    if (withdrawal?.over) {
      toast.error(`${category.name} only holds ${fmtAnchor(Math.max(0, withdrawal.available), anchorCurrency)}.`);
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
        amount: parsedAmount,
        currency: values.currency,
        type: values.type,
        categoryId: values.categoryId,
        note: values.note,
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

  return (
    <>
      <Sheet open={open} onOpenChange={o => { if (!o) close(); }}>
        <SheetContent
          side={useBottomSheet ? 'bottom' : 'right'}
          className={cn(
            'w-full mx-auto flex flex-col gap-0 p-0 overflow-y-auto',
            'max-h-[92dvh] max-w-[560px] !rounded-t-[24px]',
            'min-[1025px]:mx-0 min-[1025px]:h-full min-[1025px]:max-h-none min-[1025px]:!w-[420px] min-[1025px]:!max-w-[420px] min-[1025px]:!rounded-none',
          )}
        >
          <div className="flex justify-center pt-2.5 pb-1 min-[1025px]:hidden">
            <div className="h-1.5 w-10 rounded-full bg-border" />
          </div>
          <SheetHeader className="px-5 pt-5 pb-4 border-b border-border">
            <SheetTitle>{editingTx ? 'Edit transaction' : isWithdrawal ? 'Withdraw from savings' : 'Add transaction'}</SheetTitle>
            <SheetDescription className={cn('text-[11.5px]', (editingTx || !isWithdrawal) && 'mono')}>
              {editingTx ? `id · ${editingTx.id}` : isWithdrawal ? 'Moves money back into your balance' : 'Record a one-off or recurring entry'}
            </SheetDescription>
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
            className="flex flex-col flex-1"
          >
            <div className="p-5 space-y-4 flex-1">

              {/* Type segmented */}
              <div className="space-y-1.5">
                <Label id="tx-type-label">Type</Label>
                <div role="group" aria-labelledby="tx-type-label" className="grid grid-cols-3 gap-1 p-0.5 bg-secondary border border-border rounded-md">
                  {TYPE_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={typeKind === o.value}
                      onClick={() => { if (typeKind !== o.value) setValue('type', o.value); }}
                      className={cn(
                        'h-11 xl:h-8 text-[12.5px] font-medium rounded-[5px] transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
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
                    className="mt-2"
                    size={useBottomSheet ? 'lg' : 'sm'}
                    fullWidth
                    options={SAVINGS_DIRECTION}
                    value={type as 'SAVINGS' | 'WITHDRAWAL'}
                    onChange={v => setValue('type', v)}
                  />
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label htmlFor="tx-description">Description</Label>
                <Input
                  id="tx-description"
                  placeholder="e.g. Spar weekly groceries"
                  aria-invalid={!!errors.description}
                  aria-describedby={errors.description ? 'tx-description-error' : undefined}
                  className={errors.description ? 'border-destructive' : ''}
                  {...register('description')}
                  value={descVal}
                  onChange={e => setValue('description', e.target.value)}
                />
                {errors.description && (
                  <p id="tx-description-error" className="text-[11px] text-destructive">{errors.description.message}</p>
                )}
              </div>

              {/* Amount + currency */}
              <div className="space-y-1.5">
                <Label htmlFor="tx-amount" hint="HUF equivalent shown below">Amount</Label>
                <div className="grid grid-cols-[1fr_88px] gap-2">
                  <Input
                    id="tx-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    aria-invalid={!!errors.amount}
                    aria-describedby={errors.amount ? 'tx-amount-error' : undefined}
                    className={cn('text-right', errors.amount && 'border-destructive')}
                    {...register('amount')}
                    value={amtStr}
                    onChange={e => setValue('amount', e.target.value.replace(/[^0-9.,]/g, ''))}
                  />
                  <Select
                    value={currency}
                    onValueChange={v => v && setValue('currency', v as FormValues['currency'])}
                  >
                    <SelectTrigger aria-label="Currency" className="h-9! w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['HUF', 'EUR', 'USD', 'GBP'].map(c => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {currency !== anchorCurrency && amtNum > 0 && (
                  <div className="text-[11.5px] text-muted-foreground mono">
                    ≈ {fmtAnchor(hufEquiv, anchorCurrency)} at 1 {currency} = {rate.toFixed(2)} {anchorCurrency}
                  </div>
                )}
                {errors.amount && (
                  <p id="tx-amount-error" className="text-[11px] text-destructive">{errors.amount.message}</p>
                )}
              </div>

              {/* Date */}
              <div className="space-y-1.5">
                <Label htmlFor="tx-date">Date</Label>
                <DatePicker
                  id="tx-date"
                  value={dateVal}
                  onChange={v => setValue('date', v)}
                />
              </div>

              {/* Category pills */}
              <div className="space-y-1.5">
                <Label id="tx-category-label" hint={`${eligibleCategories.length} ${typeKind.toLowerCase()} categories`}>
                  {isWithdrawal ? 'From' : 'Category'}
                </Label>
                {/* One horizontally scrolling row on phones — eleven chips wrap to four
                    rows otherwise, pushing the rest of the form off screen. From md
                    there is room to show them all at once. */}
                <div
                  ref={categoryRowRef}
                  role="group"
                  aria-labelledby="tx-category-label"
                  aria-describedby={errors.categoryId ? 'tx-category-error' : undefined}
                  className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-x-visible md:pb-0 md:mx-0 md:px-0"
                >
                  {eligibleCategories.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      data-category-chip={c.id}
                      aria-pressed={categoryId === c.id}
                      onClick={() => pickCategory(c.id)}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 px-3 py-2 xl:py-1 rounded-full border text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                        categoryId === c.id
                          ? 'border-ring/60 bg-accent text-foreground'
                          : suggestedId === c.id
                            ? 'border-dashed border-ring/60 bg-transparent text-foreground'
                            : 'border-border bg-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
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
                {withdrawal && withdrawal.over && (
                  <p role="alert" className="text-[11.5px] text-destructive">
                    {potName} only holds <span className="tabular">{fmtAnchor(Math.max(0, withdrawal.available), anchorCurrency)}</span>.
                  </p>
                )}
                {withdrawal && !withdrawal.over && withdrawal.after !== null && amtNum > 0 && (
                  <div className="flex justify-between text-[12px] text-muted-foreground rounded-md bg-secondary/60 px-3 py-2">
                    <span>{potName} after</span>
                    <span className="tabular text-foreground">{fmtAnchor(withdrawal.after, anchorCurrency)}</span>
                  </div>
                )}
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
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Counts as this rule&apos;s next payment, so it won&apos;t be logged again on its due date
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

              {/* Delete link — edit mode only */}
              {editingTx && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="text-[12px] text-destructive hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-destructive/60 rounded"
                  >
                    Delete this transaction…
                  </button>
                </div>
              )}
            </div>

            {/* Sticky footer */}
            <div className="pl-[max(env(safe-area-inset-left),1.5rem)] pr-[max(env(safe-area-inset-right),1.5rem)] pt-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] border-t border-border flex items-center justify-between bg-secondary/15 shrink-0">
              <div className="text-[11.5px] text-muted-foreground">
                {editingTx
                  ? <span className="inline-flex items-center gap-1.5"><CheckIcon className="w-3.5 h-3.5 text-income" />Autosaved drafts</span>
                  : 'New entry'}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={!!withdrawal?.over}>
                  {editingTx ? 'Save changes' : isWithdrawal ? (amtNum > 0 ? `Withdraw ${fmtAnchor(amtNum, currency)}` : 'Withdraw') : 'Add transaction'}
                </Button>
              </div>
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
