'use client';

import { useEffect, useMemo, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { Repeat } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { TabletRail } from './TabletRail';
import { Header } from './Header';
import { MobileTopBar } from './MobileTopBar';
import { MobileNav, type NavShortcuts } from './MobileNav';
import { useTransactionSheet } from '@/components/providers/sheet-context';
import { FabProvider } from '@/components/providers/fab-context';
import { notify } from '@/lib/ui-notify';
import { useGlobalKeys } from '@/lib/hooks/use-global-keys';
import type { AnchorRates } from '@/lib/fx';
import { countdown } from '@/lib/recurring/countdown';
import { useDrawOnce } from '@/lib/hooks/use-draw-once';
import { useThemeColor } from '@/lib/hooks/use-theme-color';
import { useToday } from '@/lib/hooks/use-today';
import { TransactionForm, type SerializedCategory, type SerializedRecurringRule } from '@/components/transactions/TransactionForm';
import { upsertTransaction, type TxInput } from '@/server-actions/transactions';
import { syncDueRecurringRulesAction } from '@/server-actions/recurring-sync';

interface AppShellProps {
  children: React.ReactNode;
  /** The server's day, `YYYY-MM-DD`. */
  today: string;
  categories: SerializedCategory[];
  recurringRules: SerializedRecurringRule[];
  rates: AnchorRates;
  displayName?: string;
  /** The model that writes insights, named beside that page's title on phones. */
  model: string;
  /** Recents, next charges and pots for the phone tab bar's hold lists. */
  shortcuts: NavShortcuts;
}

export function AppShell({
  children,
  today,
  categories,
  recurringRules,
  rates,
  displayName,
  model,
  shortcuts,
}: AppShellProps) {
  const { openNew, close } = useTransactionSheet();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const day = useToday(today);
  const coming = useMemo(() => countdown(recurringRules.map((r) => r.nextDue), day), [recurringRules, day]);

  const keyHandlers = useMemo(() => ({ n: openNew, N: openNew }), [openNew]);
  useGlobalKeys(keyHandlers);
  useDrawOnce(pathname);
  useThemeColor(pathname);

  // On mobile the document scrolls; on desktop <main> scrolls. Reset both.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('main-content')?.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    startTransition(async () => {
      try {
        const result = await syncDueRecurringRulesAction();
        if (!cancelled && result.transactionsCreated > 0) {
          notify.success(
            `Logged ${result.transactionsCreated} recurring transaction${result.transactionsCreated === 1 ? '' : 's'}.`,
            Repeat,
          );
        }
      } catch {
        // Cron also runs recurring sync; app-open sync is a quiet safety net.
      }
    });

    return () => {
      cancelled = true;
    };
  }, [startTransition]);

  function handleFormSubmit(input: TxInput, _category: SerializedCategory) {
    startTransition(async () => {
      try {
        const result = await upsertTransaction(input);
        if ('error' in result) {
          notify.error(result.error);
          return;
        }
        notify.success(input.id ? 'Transaction updated.' : input.type === 'WITHDRAWAL' ? `Withdrawal saved: ${input.description}` : `Added ${input.description}`);
        close();
      } catch {
        notify.error('Failed to save transaction');
      }
    });
  }

  // TransactionsView mounts its own TransactionForm with optimistic updates;
  // the global one covers every other page.
  const showGlobalSheet = !pathname.startsWith('/transactions');

  return (
    <FabProvider>
      {/* On phones a short page still fills the screen: behind it is the status bar's colour,
          ready for a bounce. Installed on iOS, `dvh` can leave out the status bar. */}
      <div className="w-full flex flex-col md:h-dvh md:flex-row md:overflow-hidden bg-background text-foreground max-md:min-h-dvh max-md:[@media(display-mode:standalone)]:min-h-lvh">
        {/* The rail's drawer floats over the page, so the shell only ever reserves
            its collapsed width — opening it never reflows the content. */}
        <div className="hidden md:block min-[1025px]:!hidden relative w-[76px] shrink-0">
          <TabletRail
            coming={coming}
            onQuickAdd={openNew}
            className="flex"
          />
        </div>
        <Sidebar
          coming={coming}
          onQuickAdd={openNew}
          className="hidden min-[1025px]:flex"
        />
        <div className="shell-page flex flex-col min-w-0 bg-background md:flex-1 md:min-h-0 md:overflow-hidden">
          <Header displayName={displayName} className="hidden md:flex" />
          <MobileTopBar displayName={displayName} model={model} />
          <main
            id="main-content"
            className="pt-2 has-[[data-top]]:pt-0 pb-[calc(6.5rem+env(safe-area-inset-bottom))] overflow-x-hidden md:pb-0 md:flex-1 md:min-h-0 md:overflow-y-auto md:overscroll-contain"
          >
            {children}
          </main>
        </div>
        <MobileNav onAdd={openNew} coming={coming} shortcuts={shortcuts} />
        {showGlobalSheet && (
          <TransactionForm
            categories={categories}
            recurringRules={recurringRules}
            rates={rates}
            onFormSubmit={handleFormSubmit}
            anchorCurrency={shortcuts.anchorCurrency}
          />
        )}
      </div>
    </FabProvider>
  );
}
