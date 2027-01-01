'use client';

import { useCallback, useEffect, useMemo, useOptimistic, useState, startTransition, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

import type { TransactionSource } from '@prisma/client';
import { markReviewed, upsertTransaction, type TxInput } from '@/server-actions/transactions';
import { createRuleFromDescription } from '@/server-actions/category-rules';
import { useTransactionSheet, type EditingTx } from '@/components/providers/sheet-context';
import { CategoryList } from '@/components/transactions/CategoryList';
import { ExportTransactionsButton } from '@/components/transactions/ExportTransactionsDialog';
import { LedgerEmpty } from '@/components/transactions/LedgerEmpty';
import { LedgerList } from '@/components/transactions/LedgerList';
import type { TxGroup } from '@/components/transactions/LedgerRow';
import { LedgerTable } from '@/components/transactions/LedgerTable';
import { FilterChips, LedgerToolbar } from '@/components/transactions/LedgerToolbar';
import { ReviewBar } from '@/components/transactions/ReviewBar';
import { RuleOfferToast, RuleSavedMessage } from '@/components/transactions/RuleOfferToast';
import { matchesReviewFilter, matchesSearch } from '@/components/transactions/rows';
import { StatementTop } from '@/components/transactions/StatementTop';
import { TransactionForm, type SerializedCategory, type SerializedRecurringRule } from '@/components/transactions/TransactionForm';
import { TransactionSearch } from '@/components/transactions/TransactionSearch';
import { buttonVariants } from '@/components/ui/button';
import { PaginationControls } from '@/components/ui/pagination';
import type { RuleOffer } from '@/lib/categorise/sheet';
import type { OriginalMoney } from '@/lib/foreign-currencies';
import { shiftMonthKey } from '@/lib/format';
import type { AnchorRates } from '@/lib/fx';
import { anchorValue } from '@/lib/transactions/anchor';
import { ledgerHeading, ledgerTotal, monthTitle, spendingByCategory, trendDays, trendSteps, withSavedRow } from '@/lib/transactions/ledger';
import { dropLedgerMove, goToLedgerMonth, setLedgerParam, settleLedgerMove } from '@/lib/transactions/query';
import { matchesTypeFilter, parseTypeFilter, signedForType, type TxType } from '@/lib/transactions/type';
import { notify } from '@/lib/ui-notify';
import { cn } from '@/lib/utils';

export interface SerializedTx {
  id: string;
  date: string; // "YYYY-MM-DD"
  description: string;
  note?: string | null;
  amount: number; // signed — negative for EXPENSE/SAVINGS, positive for INCOME/WITHDRAWAL
  // Frozen anchor value (signed), using the rate locked when the row was logged.
  // Absent on optimistic rows not yet round-tripped → falls back to a live rate.
  amountAnchor?: number | null;
  currency: string;
  /** What was paid, when the ingest converted it to `amount`. */
  original?: OriginalMoney | null;
  type: TxType;
  categoryId: string;
  category: SerializedCategory;
  recurringRuleId: string | null;
  recurringRuleName?: string | null;
  /** Occurrence settled by "Log recurring early" (`YYYY-MM-DD`). */
  coversDueDate?: string | null;
  /** Which writer logged the row (plan 07). Absent on optimistic rows. */
  source?: TransactionSource;
  /** Filed on a guess by a writer nobody was watching; editing clears it. */
  needsReview?: boolean;
}

// Newest-first rows, one group per day.
function buildGroups(list: SerializedTx[]): TxGroup[] {
  const groups: TxGroup[] = [];
  for (const t of list) {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return groups;
}

// After an edit moves a merchant to another category, offer to make it stick.
// Nothing is saved unless the action is pressed.
function offerRule(offer: RuleOffer, category: SerializedCategory) {
  toast.custom((id) => (
    <RuleOfferToast
      merchant={offer.merchant}
      category={category}
      onDismiss={() => toast.dismiss(id)}
      onRemember={async () => {
        toast.dismiss(id);
        const result = await createRuleFromDescription({ categoryId: offer.categoryId, description: offer.merchant });
        if ('error' in result) toast.error(result.error);
        else notify.success(
          `“${result.rule.pattern}” now files under ${category.name}.`,
          undefined,
          <RuleSavedMessage pattern={result.rule.pattern} category={category} />,
        );
      }}
    />
  ), { duration: 10_000 });
}

const PAGE_SIZE = 20;

export function TransactionsView({
  transactions,
  categories,
  recurringRules,
  rates,
  monthKey,
  today,
  anchorCurrency,
}: {
  transactions: SerializedTx[];
  categories: SerializedCategory[];
  recurringRules: SerializedRecurringRule[];
  rates: AnchorRates;
  /** The month on the page, `YYYY-MM`. */
  monthKey: string;
  /** Today on the server, `YYYY-MM-DD`, so the first paint and the browser agree. */
  today: string;
  anchorCurrency: string;
}) {
  const { openEdit } = useTransactionSheet();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Both filters are read from the address; there is no second copy to keep in step.
  const query = searchParams.get('q') ?? '';
  const type = parseTypeFilter(searchParams.get('type'));
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState(false);
  const [page, setPage] = useState(1);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Another month starts over, except for the search and type, which are in the address.
  // Any other choice goes back to the first page.
  const [shownMonth, setShownMonth] = useState(monthKey);
  if (shownMonth !== monthKey) {
    setShownMonth(monthKey);
    setCategoryId(null);
    setReviewFilter(false);
  }
  const filters = [monthKey, query, type, categoryId, reviewFilter].join('\n');
  const [pagedFilters, setPagedFilters] = useState(filters);
  if (pagedFilters !== filters) {
    setPagedFilters(filters);
    setPage(1);
  }

  const goToMonth = (delta: 1 | -1) => goToLedgerMonth(shiftMonthKey(monthKey, delta), (href) => router.push(href));
  useEffect(settleLedgerMove, [monthKey, searchParams]);
  useEffect(() => {
    window.addEventListener('popstate', dropLedgerMove);
    return () => {
      window.removeEventListener('popstate', dropLedgerMove);
      dropLedgerMove();
    };
  }, []);

  // Optimistic layer — new/edited rows appear instantly before the server round-trip
  const [optimisticTxs, addOptimistic] = useOptimistic(
    transactions,
    (state: SerializedTx[], newTx: SerializedTx) => {
      // The sheet cannot change what was paid, so an edited row keeps it.
      const original = state.find(t => t.id === newTx.id)?.original ?? null;
      return withSavedRow(state, { ...newTx, original }, monthKey);
    },
  );

  const handleFormSubmit = useCallback(
    (input: TxInput, category: SerializedCategory, { ruleOffer }: { ruleOffer: RuleOffer | null }) => {
      const signedAmount = signedForType(input.amount, input.type);
      const optimisticRow: SerializedTx = {
        id: input.id ?? `optimistic-${Date.now()}`,
        date: input.date,
        description: input.description,
        note: input.note ?? null,
        amount: signedAmount,
        currency: input.currency,
        type: input.type,
        categoryId: input.categoryId,
        category,
        recurringRuleId: input.recurringRuleId ?? null,
      };

      startTransition(async () => {
        addOptimistic(optimisticRow);
        try {
          const result = await upsertTransaction(input);
          if ('error' in result) {
            toast.error(result.error);
            return;
          }
          notify.success(result.notice ?? (input.id ? 'Transaction updated.' : 'Transaction added.'));
          if (ruleOffer) offerRule(ruleOffer, category);
        } catch {
          toast.error('Failed to save. Changes have been rolled back.');
        }
      });
    },
    [addOptimistic],
  );

  // Rows still under review in the loaded month (plan 07). The filter switches
  // itself off once the last one is reviewed, so the ledger never sits empty.
  const reviewIds = useMemo(
    () => optimisticTxs.filter(t => t.needsReview && !t.id.startsWith('optimistic-')).map(t => t.id),
    [optimisticTxs],
  );
  const reviewOnly = reviewFilter && reviewIds.length > 0;
  const [reviewPending, startReview] = useTransition();

  const markAllReviewed = useCallback(() => {
    const ids = reviewIds;
    startReview(async () => {
      for (const t of optimisticTxs) if (t.needsReview) addOptimistic({ ...t, needsReview: false });
      const result = await markReviewed(ids);
      if ('error' in result) {
        toast.error(result.error);
        return;
      }
      notify.success(`${result.count} transaction${result.count === 1 ? '' : 's'} marked reviewed.`);
      setReviewFilter(false);
    });
  }, [reviewIds, optimisticTxs, addOptimistic]);

  const value = useCallback((t: SerializedTx) => anchorValue(t, rates), [rates]);
  const spending = useMemo(() => spendingByCategory(optimisticTxs, value), [optimisticTxs, value]);
  // A category whose last expense was deleted or moved is no longer in the list.
  const category = spending.find(c => c.id === categoryId) ?? null;

  // The one filtered list: the figure, the trend, the count and the ledger all come from it.
  const filtered = useMemo(() => {
    const q = query.trim();
    return optimisticTxs.filter(t =>
      matchesReviewFilter(t, reviewOnly)
      && matchesTypeFilter(t.type, type)
      && (!category || t.categoryId === category.id)
      && matchesSearch(t, q));
  }, [optimisticTxs, query, type, category, reviewOnly]);

  const savings = type === 'SAVINGS';
  const { total, missing } = ledgerTotal(filtered, value, savings);
  const { days, length } = trendDays(monthKey, today, filtered);
  const steps = trendSteps(filtered, value, savings, days);
  const title = monthTitle(monthKey, today);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shownPage = Math.min(page, totalPages);
  const groups = buildGroups(filtered.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE));

  const handleRowClick = useCallback(
    (tx: SerializedTx) => {
      if (tx.id.startsWith('optimistic-')) return;
      const editing: EditingTx = {
        id: tx.id,
        date: tx.date,
        description: tx.description,
        note: tx.note ?? null,
        amount: Math.abs(tx.amount),
        currency: tx.currency,
        original: tx.original ?? null,
        type: tx.type,
        categoryId: tx.categoryId,
        recurringRuleId: tx.recurringRuleId,
        coversDueDate: tx.coversDueDate ?? null,
        recurringRuleName: tx.recurringRuleName ?? null,
      };
      openEdit(editing);
    },
    [openEdit],
  );

  const clearFilters = () => {
    setLedgerParam('type', null);
    setCategoryId(null);
    setReviewFilter(false);
  };
  const showEverything = () => {
    setLedgerParam('q', null);
    clearFilters();
  };
  const toggleReview = () => {
    // The alert counts the whole month, so another filter would hide some of what it names.
    if (!reviewOnly) showEverything();
    setReviewFilter(!reviewOnly);
  };

  const ledger = { value, anchor: anchorCurrency, onRow: handleRowClick };
  const anyInMonth = optimisticTxs.length > 0;
  const restricted = type !== 'all' || category !== null || reviewOnly;

  return (
    <>
      <StatementTop
        monthName={title}
        monthKey={monthKey}
        isCurrentMonth={monthKey >= today.slice(0, 7)}
        onPrev={() => goToMonth(-1)}
        onNext={() => goToMonth(1)}
        heading={ledgerHeading({ category: category?.name ?? null, type, reviewing: reviewOnly, query })}
        total={total}
        missing={missing}
        count={filtered.length}
        savings={savings}
        steps={steps}
        length={length}
        anchor={anchorCurrency}
      />

      <div className="relative bg-background max-md:-mt-[30px] max-md:rounded-t-[30px]">
        <div className="motion-rise mx-auto max-w-[1320px] px-5 pt-[26px] pb-9 md:px-7 md:pt-7">
          <TransactionSearch
            query={query}
            onValue={(q) => setLedgerParam('q', q)}
            monthName={title}
            count={filtered.length}
            results={filtered.length === 0 ? (
              <LedgerEmpty
                monthName={title}
                anyInMonth={anyInMonth}
                onShowAll={restricted ? clearFilters : undefined}
                showAll={`Search all of ${title}`}
              />
            ) : <LedgerList {...ledger} groups={buildGroups(filtered)} />}
            controls={(searchButton) => (
              <LedgerToolbar
                type={type}
                onType={(t) => setLedgerParam('type', t === 'all' ? null : t)}
                searchButton={searchButton}
              />
            )}
          >
            <FilterChips
              category={category?.name ?? null}
              onClearCategory={() => setCategoryId(null)}
              query={query}
              onClearQuery={() => setLedgerParam('q', null)}
            />
            <ReviewBar
              className="mb-3"
              count={reviewIds.length}
              active={reviewOnly}
              onToggle={toggleReview}
              onMarkAll={markAllReviewed}
              pending={reviewPending}
            />
            <div className={cn('grid items-start', spending.length > 0 && 'wide:grid-cols-[minmax(0,1fr)_300px] wide:gap-8')}>
              <div className="min-w-0">
                {filtered.length === 0 ? (
                  <LedgerEmpty monthName={title} anyInMonth={anyInMonth} onShowAll={showEverything} />
                ) : (
                  <>
                    <LedgerTable {...ledger} groups={groups} className="hidden md:block" />
                    <LedgerList {...ledger} groups={groups} className="md:hidden" />
                  </>
                )}
                <PaginationControls page={shownPage} totalPages={totalPages} onChange={setPage} className="mt-6" />
                <ExportTransactionsButton className={cn(buttonVariants({ variant: 'surface' }), 'mt-4 w-full md:hidden')} />
              </div>
              {spending.length > 0 && (
                <CategoryList
                  categories={spending}
                  chosen={category?.id ?? null}
                  onChoose={setCategoryId}
                  anchor={anchorCurrency}
                  className="sticky top-5 hidden wide:block"
                />
              )}
            </div>
          </TransactionSearch>
        </div>
      </div>

      {/* Shared sheet + delete dialog */}
      <TransactionForm
        categories={categories}
        recurringRules={recurringRules}
        rates={rates}
        onFormSubmit={handleFormSubmit}
        deleteConfirmOpen={deleteConfirmOpen}
        setDeleteConfirmOpen={setDeleteConfirmOpen}
        anchorCurrency={anchorCurrency}
      />
    </>
  );
}
