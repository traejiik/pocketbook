'use client';

import { useState, useOptimistic, startTransition, useTransition, useMemo, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SearchIcon, ChevronRightIcon, ChevronDownIcon, RepeatIcon } from 'lucide-react';
import { toast } from 'sonner';

import { notify } from '@/lib/ui-notify';
import type { TransactionSource } from '@prisma/client';
import { markReviewed, upsertTransaction, type TxInput } from '@/server-actions/transactions';
import { createRuleFromDescription } from '@/server-actions/category-rules';
import type { RuleOffer } from '@/lib/categorise/sheet';
import { useTransactionSheet, type EditingTx } from '@/components/providers/sheet-context';
import { fmtDate, dayOfWeek, monthKeyOf, shiftMonthKey } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Segmented } from '@/components/ui/segmented';
import { CalmCard } from '@/components/finance/CalmCard';
import { CategoryAvatar } from '@/components/finance/CategoryAvatar';
import { MonthNetStrip } from '@/components/transactions/MonthNetStrip';
import { ReviewBar, ReviewDot, WalletMark } from '@/components/transactions/ReviewBar';
import { RuleOfferToast, RuleSavedMessage } from '@/components/transactions/RuleOfferToast';
import { ConvertedDot } from '@/components/transactions/ConvertedDot';
import { NoteMark } from '@/components/transactions/NoteMark';
import { convertedText, matchesReviewFilter, matchesSearch, paidAmountText, rowLabelFor } from '@/components/transactions/rows';
import { MobileTransactions, TransactionSearchFrame } from '@/components/transactions/MobileTransactions';
import { PaginationControls } from '@/components/ui/pagination';
import { TransactionForm, type SerializedCategory, type SerializedRecurringRule } from '@/components/transactions/TransactionForm';
import type { OriginalMoney } from '@/lib/foreign-currencies';
import type { AnchorRates } from '@/lib/fx';
import { anchorValue } from '@/lib/transactions/anchor';
import { isSavingsType, matchesTypeFilter, parseTypeFilter, signedForType, typeGlyph, type TxType, type TxTypeFilter } from '@/lib/transactions/type';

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

type TypeFilter = TxTypeFilter;
interface TxGroup {
  date: string;
  items: SerializedTx[];
}

interface TransactionsViewProps {
  transactions: SerializedTx[];
  categories: SerializedCategory[];
  recurringRules: SerializedRecurringRule[];
  rates: AnchorRates;
  monthLabel: string;
  currentMonthISO: string;
  anchorCurrency?: string;
  /** What this month opened with (carry-over), or null when unavailable. */
  openingBalance?: number | null;
}

// Pre-sorted (newest-first) list → ordered date groups.
function buildGroups(list: SerializedTx[]): TxGroup[] {
  const groups: TxGroup[] = [];
  for (const t of list) {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return groups;
}

function amountColor(type: SerializedTx['type']): string {
  return type === 'INCOME' ? 'hsl(var(--income))'
    : isSavingsType(type) ? 'hsl(var(--savings))'
    : 'hsl(var(--expense))';
}

function amountSign(type: SerializedTx['type']): string {
  return typeGlyph(type);
}

// Below xl the wide fixed columns would leave the description no room beside the
// 224px sidebar, so they are narrower there.
const DESKTOP_GRID =
  'grid-cols-[64px_minmax(0,1fr)_140px_136px_100px_20px] xl:grid-cols-[110px_1fr_220px_150px_130px_36px]';
const TABLET_GRID = 'grid-cols-[80px_1fr_190px_130px]';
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
  monthLabel,
  currentMonthISO,
  anchorCurrency = 'HUF',
  openingBalance = null,
}: TransactionsViewProps) {
  const { openEdit } = useTransactionSheet();
  const router = useRouter();
  const searchParams = useSearchParams();

  const thisMonthISO = monthKeyOf(new Date());
  const isCurrentMonth = currentMonthISO === thisMonthISO;

  const navigateMonth = useCallback(
    (direction: 'prev' | 'next') => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('month', shiftMonthKey(currentMonthISO, direction === 'prev' ? -1 : 1));
      router.push(`/transactions?${params.toString()}`);
    },
    [currentMonthISO, router, searchParams],
  );

  const urlQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(urlQuery);

  // Closing the mobile/tablet search drops `?q=`, so searching the same term again
  // from the header is a new URL and reopens the results.
  const clearUrlQuery = useCallback(() => {
    if (!searchParams.has('q')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('q');
    const rest = params.toString();
    router.replace(rest ? `/transactions?${rest}` : '/transactions', { scroll: false });
  }, [router, searchParams]);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(() => {
    return parseTypeFilter(searchParams.get('type'));
  });

  useEffect(() => {
    const q = searchParams.get('q') ?? '';
    setSearch(q);
    setTypeFilter(parseTypeFilter(searchParams.get('type')));
  }, [searchParams]);

  const [catFilter, setCatFilter] = useState('all');
  const [reviewFilter, setReviewFilter] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Client-side pagination (20/page). Reset to the first page whenever the
  // filtered set changes underneath us — month nav, search, or type/category.
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, catFilter, reviewFilter, currentMonthISO]);

  // Optimistic layer — new/edited rows appear instantly before the server round-trip
  const [optimisticTxs, addOptimistic] = useOptimistic(
    transactions,
    (state: SerializedTx[], newTx: SerializedTx) => {
      const without = state.filter(t => t.id !== newTx.id);
      // The sheet cannot change what was paid, so an edited row keeps it.
      const original = state.find(t => t.id === newTx.id)?.original ?? null;
      return [{ ...newTx, original }, ...without].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
      );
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

  const reviewBar = (
    <ReviewBar
      count={reviewIds.length}
      active={reviewOnly}
      onToggle={() => setReviewFilter(v => !v)}
      onMarkAll={markAllReviewed}
      pending={reviewPending}
    />
  );

  // Desktop keeps the inline search field, so its ledger filters by query.
  const filtered = useMemo(() => {
    return optimisticTxs.filter(t => {
      if (!matchesReviewFilter(t, reviewOnly)) return false;
      if (!matchesTypeFilter(t.type, typeFilter)) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      return matchesSearch(t, search);
    });
  }, [optimisticTxs, search, typeFilter, catFilter, reviewOnly]);

  const desktopTotalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const desktopPage = Math.min(page, desktopTotalPages);
  const groups = useMemo(
    () => buildGroups(filtered.slice((desktopPage - 1) * PAGE_SIZE, desktopPage * PAGE_SIZE)),
    [filtered, desktopPage],
  );

  const net = useMemo(
    () => filtered.reduce((sum, t) => sum + (anchorValue(t, rates) ?? 0), 0),
    [filtered, rates],
  );

  // Month-to-month carry-over: the month-end running balance. A property of the
  // month, not of the filters, so it sums every row rather than `filtered`, and
  // skips categories excluded from the balance. Shown beside Net on the desktop
  // strip only.
  const balance = useMemo(
    () =>
      openingBalance === null
        ? null
        : openingBalance + optimisticTxs.reduce((sum, t) => sum + (t.category.includeInBalance ? anchorValue(t, rates) ?? 0 : 0), 0),
    [openingBalance, optimisticTxs, rates],
  );

  // Mobile/tablet base ledgers ignore the search query (search is a separate overlay);
  // it still respects the type + category filters.
  const mobileBaseList = useMemo(
    () => optimisticTxs.filter(t => {
      if (!matchesReviewFilter(t, reviewOnly)) return false;
      if (!matchesTypeFilter(t.type, typeFilter)) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      return true;
    }),
    [optimisticTxs, typeFilter, catFilter, reviewOnly],
  );
  const baseTotalPages = Math.max(1, Math.ceil(mobileBaseList.length / PAGE_SIZE));
  const basePage = Math.min(page, baseTotalPages);
  const mobileBaseGroups = useMemo(
    () => buildGroups(mobileBaseList.slice((basePage - 1) * PAGE_SIZE, basePage * PAGE_SIZE)),
    [mobileBaseList, basePage],
  );
  const mobileNet = useMemo(
    () => mobileBaseList.reduce((sum, t) => sum + (anchorValue(t, rates) ?? 0), 0),
    [mobileBaseList, rates],
  );

  // Mobile/tablet search overlay matches the query across *all* types (prototype behaviour).
  const mobileSearchList = useMemo(() => {
    if (!search) return [];
    return optimisticTxs.filter(t => matchesSearch(t, search));
  }, [optimisticTxs, search]);
  const mobileSearchGroups = useMemo(() => buildGroups(mobileSearchList), [mobileSearchList]);

  const toHuf = useCallback((tx: SerializedTx) => anchorValue(tx, rates), [rates]);

  const catOptions = useMemo(
    () => [{ id: 'all', name: 'All categories', color: '', kind: 'EXPENSE' as const }, ...categories],
    [categories],
  );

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

  function resetFilters() {
    setSearch('');
    setTypeFilter('all');
    setCatFilter('all');
    setReviewFilter(false);
  }

  const typeOptions = [
    { label: 'All', value: 'all' as TypeFilter },
    { label: 'Income', value: 'INCOME' as TypeFilter },
    { label: 'Expense', value: 'EXPENSE' as TypeFilter },
    { label: 'Savings', value: 'SAVINGS' as TypeFilter },
  ];

  const emptyState = (
    <div className="px-6 py-12 text-center text-[12.5px] text-muted-foreground">
      No transactions match.
      <button
        type="button"
        onClick={resetFilters}
        className="block mx-auto mt-3 text-[12px] text-foreground/80 hover:text-foreground underline underline-offset-2"
      >
        Reset filters
      </button>
    </div>
  );

  return (
    <div className="px-4 lg:px-7 pb-9 pt-1 max-w-[1320px] mx-auto">
      {/* ─────────── Mobile (<md) ─────────── */}
      <div className="motion-rise md:hidden">
        <MobileTransactions
          baseGroups={mobileBaseGroups}
          baseCount={mobileBaseList.length}
          mobileNet={mobileNet}
          searchGroups={mobileSearchGroups}
          searchCount={mobileSearchList.length}
          q={search}
          setSearch={setSearch}
          filter={typeFilter}
          setTypeFilter={setTypeFilter}
          monthLabel={monthLabel}
          urlQuery={urlQuery}
          onSearchClosed={clearUrlQuery}
          onPrev={() => navigateMonth('prev')}
          onNext={() => navigateMonth('next')}
          isCurrentMonth={isCurrentMonth}
          anchorCurrency={anchorCurrency}
          toHuf={toHuf}
          onRowClick={handleRowClick}
          page={basePage}
          totalPages={baseTotalPages}
          onPageChange={setPage}
          reviewBar={reviewBar}
        />
      </div>

      {/* ─────────── Tablet (md–lg) ─────────── */}
      <div className="motion-rise hidden md:block lg:hidden md:max-w-[920px] md:mx-auto">
        <TransactionSearchFrame
          className="space-y-5"
          q={search}
          setSearch={setSearch}
          searchGroups={mobileSearchGroups}
          searchCount={mobileSearchList.length}
          toHuf={toHuf}
          anchorCurrency={anchorCurrency}
          monthLabel={monthLabel}
          urlQuery={urlQuery}
          onSearchClosed={clearUrlQuery}
          onRowClick={handleRowClick}
          afterControls={reviewBar}
          closedControls={(searchButton) => (
            <div className="flex h-full items-center gap-2">
              {searchButton}
              <div className="flex-1 min-w-0">
                <Segmented size="lg" fullWidth options={typeOptions} value={typeFilter} onChange={setTypeFilter} />
              </div>
              <MonthNetStrip
                size="md"
                className="shrink-0"
                monthLabel={monthLabel}
                onPrev={() => navigateMonth('prev')}
                onNext={() => navigateMonth('next')}
                isCurrentMonth={isCurrentMonth}
                net={mobileNet}
                anchorCurrency={anchorCurrency}
              />
            </div>
          )}
          ledger={(
            <>
              <CalmCard className="overflow-hidden">
                <div className={cn('grid gap-4 items-center px-5 h-10 text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground border-b border-border/45', TABLET_GRID)} aria-hidden="true">
                  <span>Date</span>
                  <span>Description</span>
                  <span>Category</span>
                  <span className="text-right">Amount</span>
                </div>

                {mobileBaseList.length === 0 ? emptyState : mobileBaseGroups.map(g => (
                  <div key={g.date}>
                    <div className="flex items-center justify-between px-5 py-2 bg-secondary/50 border-t border-border/35">
                      <span className="mono text-[10.5px] tracking-[0.1em] text-muted-foreground uppercase">
                        {fmtDate(g.date)} · {dayOfWeek(g.date)}
                      </span>
                      <span className="mono text-[10.5px] text-muted-foreground">
                        {g.items.length} item{g.items.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {g.items.map(tx => {
                      const isOptimistic = tx.id.startsWith('optimistic-');
                      const isFx = tx.original != null || tx.currency !== anchorCurrency;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          aria-label={rowLabelFor(tx)}
                          onClick={() => handleRowClick(tx)}
                          disabled={isOptimistic}
                          className={cn(
                            'w-full grid gap-4 items-center px-5 py-3 border-t border-border/35 text-left active:bg-accent/40 hover:bg-accent/40 transition-colors',
                            TABLET_GRID,
                            isOptimistic && 'opacity-60 pointer-events-none',
                          )}
                        >
                          <span className="mono text-[12px] text-muted-foreground tabular">{fmtDate(tx.date, { short: true })}</span>

                          <span className="flex items-center gap-2.5 min-w-0">
                            <CategoryAvatar name={tx.category.name} color={tx.category.color} size={32} />
                            <span className="min-w-0 flex items-center gap-1.5">
                              {tx.needsReview && <ReviewDot />}
                              <span className="text-[13.5px] font-medium truncate">{tx.description}</span>
                              {tx.note && <NoteMark note={tx.note} />}
                              {tx.recurringRuleId && <RepeatIcon className="w-3 h-3 text-muted-foreground/50 shrink-0" />}
                              {tx.source === 'WALLET' && <WalletMark />}
                            </span>
                          </span>

                          <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tx.category.color }} />
                            <span className="truncate">{tx.category.name}</span>
                          </span>

                          <span className="text-right">
                            <span className="block tabular text-[13.5px] font-medium" style={{ color: amountColor(tx.type) }}>
                              {amountSign(tx.type)}{paidAmountText(tx)}
                            </span>
                            {isFx && (
                              <span className="flex items-center justify-end gap-1.5 tabular text-[10.5px] text-muted-foreground mt-0.5">
                                {tx.original && <ConvertedDot />}
                                {convertedText(anchorValue(tx, rates), anchorCurrency)}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </CalmCard>

              <div className="mono text-[11.5px] text-muted-foreground px-0.5">
                {mobileBaseList.length} transaction{mobileBaseList.length === 1 ? '' : 's'}
              </div>

              <PaginationControls page={basePage} totalPages={baseTotalPages} onChange={setPage} className="mt-1" />
            </>
          )}
        />
      </div>

      {/* ─────────── Desktop (lg+) ─────────── */}
      <div className="motion-rise hidden lg:block">
        <TransactionSearchFrame
          className="space-y-4"
          q={search}
          setSearch={setSearch}
          searchGroups={mobileSearchGroups}
          searchCount={mobileSearchList.length}
          toHuf={toHuf}
          anchorCurrency={anchorCurrency}
          monthLabel={monthLabel}
          onRowClick={handleRowClick}
          afterControls={reviewBar}
          closedControls={(searchButton) => (
            <div className="flex h-full items-center gap-3 flex-nowrap">
              {/* Full search field once the row is wide enough (xl+). From there it is
                  the one item that shrinks, so a long balance takes room from it instead
                  of pushing the strip past the ledger. The category select is capped for
                  the same reason: it is as wide as its longest name. */}
              <label className="hidden xl:flex items-center gap-2.5 h-9 px-3.5 rounded-[10px] bg-card border border-border/50 focus-within:border-ring/50 transition-colors w-[240px] min-w-[120px] cursor-text">
                <SearchIcon className="w-[15px] h-[15px] text-muted-foreground shrink-0" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="flex-1 bg-transparent outline-none text-[12.5px] text-ellipsis placeholder:text-muted-foreground min-w-0"
                  placeholder="Search transactions…"
                />
              </label>

              {/* Collapsed tablet/mobile search affordance until there's room */}
              <span className="xl:hidden shrink-0 [&>button]:w-9 [&>button]:h-9 [&>button]:rounded-[10px]">
                {searchButton}
              </span>

              <Segmented className="shrink-0 [&>button]:h-[30px]" options={typeOptions} value={typeFilter} onChange={setTypeFilter} />

              {/* Below xl there is no search field to give way, so the select does. */}
              <div className="relative min-w-12 xl:shrink-0">
                <select
                  value={catFilter}
                  onChange={e => setCatFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="appearance-none w-full max-w-[180px] truncate h-9 pl-3.5 pr-8 rounded-[10px] bg-card border border-border/50 hover:border-border text-[12.5px] text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-ring/60 transition-colors"
                >
                  {catOptions.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground pointer-events-none" />
              </div>

              <MonthNetStrip
                size="sm"
                className="ml-auto shrink-0"
                monthLabel={monthLabel}
                onPrev={() => navigateMonth('prev')}
                onNext={() => navigateMonth('next')}
                isCurrentMonth={isCurrentMonth}
                net={net}
                balance={balance}
                anchorCurrency={anchorCurrency}
              />
            </div>
          )}
          ledger={(
            <>
              <CalmCard className="overflow-hidden">
                <div className={cn('grid gap-3 items-center px-6 h-11 text-[11px] mono uppercase tracking-[0.12em] text-muted-foreground border-b border-border/45', DESKTOP_GRID)} aria-hidden="true">
                  <span>Date</span>
                  <span>Description</span>
                  <span>Category</span>
                  <span className="text-right">Amount</span>
                  <span className="text-right">In {anchorCurrency}</span>
                  <span />
                </div>

                {filtered.length === 0 ? emptyState : groups.map(g => (
                  <div key={g.date}>
                    <div className="flex items-center justify-between px-6 py-2 bg-secondary/35">
                      <span className="mono text-[10.5px] tracking-[0.1em] text-muted-foreground uppercase">
                        {fmtDate(g.date)} · {dayOfWeek(g.date)}
                      </span>
                      <span className="mono text-[10.5px] tracking-[0.1em] text-muted-foreground uppercase">
                        {g.items.length} item{g.items.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {g.items.map(tx => {
                      const isOptimistic = tx.id.startsWith('optimistic-');
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          aria-label={rowLabelFor(tx)}
                          onClick={() => handleRowClick(tx)}
                          disabled={isOptimistic}
                          className={cn(
                            'w-full grid gap-3 items-center px-6 py-[13px] border-t border-border/35 text-left hover:bg-accent/40 transition-colors',
                            DESKTOP_GRID,
                            isOptimistic && 'opacity-60 pointer-events-none',
                          )}
                        >
                          <span className="mono text-[12px] text-muted-foreground tabular">{fmtDate(tx.date, { short: true })}</span>

                          <span className="flex items-center gap-1.5 min-w-0">
                            {tx.needsReview && <ReviewDot />}
                            <span className="text-[13.5px] font-medium truncate">{tx.description}</span>
                            {tx.note && <NoteMark note={tx.note} />}
                            {tx.recurringRuleId && <RepeatIcon className="w-3 h-3 text-muted-foreground/70 shrink-0" />}
                            {tx.source === 'WALLET' && <WalletMark />}
                          </span>

                          <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: tx.category.color }} />
                            <span className="truncate">{tx.category.name}</span>
                          </span>

                          <span className="text-right tabular text-[13.5px] font-medium" style={{ color: amountColor(tx.type) }}>
                            {amountSign(tx.type)}{paidAmountText(tx)}
                          </span>

                          <span className="flex items-center justify-end gap-1.5 tabular text-[12px] text-muted-foreground">
                            {tx.original && <ConvertedDot />}
                            {convertedText(anchorValue(tx, rates), anchorCurrency, '')}
                          </span>

                          <span className="flex justify-end text-muted-foreground/60">
                            <ChevronRightIcon className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </CalmCard>

              <div className="mt-3 text-[11.5px] text-muted-foreground">
                {filtered.length} transaction{filtered.length === 1 ? '' : 's'}
              </div>

              <PaginationControls page={desktopPage} totalPages={desktopTotalPages} onChange={setPage} className="mt-2" />
            </>
          )}
        />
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
    </div>
  );
}
