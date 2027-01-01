import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

const root = process.cwd();

function source(file: string) {
  return readFileSync(path.join(root, file), 'utf8');
}

function occurrences(haystack: string, needle: string) {
  return haystack.split(needle).length - 1;
}

function expectBefore(haystack: string, first: string, second: string) {
  expect(haystack.indexOf(first)).toBeGreaterThanOrEqual(0);
  expect(haystack.indexOf(second)).toBeGreaterThanOrEqual(0);
  expect(haystack.indexOf(first)).toBeLessThan(haystack.indexOf(second));
}

describe('tablet breakpoint contract', () => {
  test('shell swaps mobile, tablet rail, and desktop sidebar at v5 breakpoints', () => {
    const appShell = source('components/shell/AppShell.tsx');
    const sidebar = source('components/shell/Sidebar.tsx');
    const tabletRail = source('components/shell/TabletRail.tsx');
    const mobileNav = source('components/shell/MobileNav.tsx');
    const mobileTopBar = source('components/shell/MobileTopBar.tsx');
    const header = source('components/shell/Header.tsx');

    expect(appShell).toContain('w-full flex flex-col md:h-dvh md:flex-row md:overflow-hidden');
    // The rail's drawer floats, so the shell reserves only its collapsed width.
    expect(appShell).toContain('hidden md:block min-[1025px]:!hidden relative w-[76px] shrink-0');
    expect(appShell).toContain('className="hidden min-[1025px]:flex"');
    expect(appShell).toContain('<Header displayName={displayName} className="hidden md:flex" />');
    expect(appShell).toContain('<MobileTopBar displayName={displayName} />');
    expect(appShell).toContain('pb-[calc(6.5rem+env(safe-area-inset-bottom))] overflow-x-hidden md:pb-0');

    // Opening the rail must not reflow the page, so it overlays with a scrim and
    // is transient: closed on navigation and on Escape, and never persisted.
    expect(tabletRail).not.toContain('pb-rail-collapsed');
    expect(tabletRail).toContain('aria-label="Close navigation"');
    // Above the header (z-30), so the shade covers it too, and under the drawer (z-40)
    expect(tabletRail).toContain("'fixed inset-0 z-35 bg-black/45");
    expect(tabletRail).toContain("useEffect(() => { setCollapsed(true); }, [pathname]);");
    // The rail never changes width: the 248px drawer is a separate layer revealed
    // by opacity + transform, inert while closed, with icons aligned to the rail.
    expect(tabletRail).toContain("className={cn('w-[76px]', className)} inert={!collapsed}");
    expect(tabletRail).toContain("'w-[248px] rounded-r-[28px] shadow-pb-3 [transition:translate_300ms_");
    expect(tabletRail).toContain("collapsed ? 'opacity-0 -translate-x-6 pointer-events-none' : 'opacity-100 translate-x-0'");
    expect(tabletRail).not.toContain('transition-[width]');
    expect(tabletRail).toContain("collapsed ? 'justify-center' : 'gap-3 pl-[13px] pr-3'");
    expect(tabletRail).toContain('aria-label={collapsed ? \'Expand sidebar\' : \'Collapse sidebar\'}');
    expect(tabletRail).toContain('absolute top-[9px] right-[9px] size-2 rounded-full bg-warning');

    expect(tabletRail).toContain("'absolute inset-y-0 left-0 z-40 flex-col bg-background px-4 pt-5 pb-4'");
    expect(sidebar).toContain("'w-[224px] shrink-0 flex-col bg-background px-3 pt-5 pb-4'");
    expect(sidebar).toContain("import { LogoMark } from '@/components/shell/LogoMark';");
    expect(sidebar).toContain('text-[15px] font-semibold tracking-tight');
    expect(sidebar).toContain('<RenewalsBadge count={upcomingRenewalsCount} />');
    expect(sidebar).toContain('aria-label="Add transaction (N)"');

    // One row: five equal tabs, then a round Add with nothing reserved around it.
    expect(mobileNav).toContain(
      'md:hidden fixed z-40 left-[max(env(safe-area-inset-left),0.875rem)] right-[calc(max(env(safe-area-inset-right),0.875rem)+66px)] bottom-[calc(env(safe-area-inset-bottom)+1.125rem)] grid h-14 grid-cols-5 touch-none',
    );
    for (const label of ['Home', 'Transactions', 'Recurring', 'Savings']) {
      expect(mobileNav).toContain(`label: '${label}'`);
    }
    // Add stays in its corner while a list is open, as that list's Close.
    expect(mobileNav).toContain("aria-label={touch.open ? 'Close list' : 'Add transaction'}");
    expect(mobileNav).not.toContain('inert={touch.open}');
    // Icons only, so every tab is named for screen readers, folded or not.
    expect(mobileNav).toContain("'aria-label': folded && on ? `Show navigation, ${label}` : label");
    // A folded bar must not take taps meant for the page beside the plate.
    expect(mobileNav).toContain("folded && 'pointer-events-none'");
    expect(mobileNav).toContain("folded && (on ? 'pointer-events-auto' : 'pointer-events-none')");
    // The hold list floats above the bar, stays mounted so it can close back
    // into its tab, and is out of reach until it opens. It is not a Sheet.
    const holdList = source('components/shell/MobileNavList.tsx');
    expect(mobileNav).not.toContain('side="bottom"');
    expect(holdList).toContain('bottom-[calc(env(safe-area-inset-bottom)+5.125rem)]');
    expect(holdList).toContain('inert={!open}');
    expect(mobileNav).toContain('aria-label="Close menu"');
    // Rule 18: nothing here measures the viewport to choose a layout.
    expect(mobileNav).not.toContain('innerWidth');
    expect(holdList).not.toContain('innerWidth');

    // The renewals count rides Recurring on mobile only. The sidebar and rail
    // show Renewals as its own item, so there the badge stays put.
    expect(mobileNav).toContain("id === 'recurring' && upcomingRenewalsCount > 0");
    expect(sidebar).toContain("item.id === 'renewals' && upcomingRenewalsCount > 0");
    expect(tabletRail).toContain("item.id === 'renewals' && upcomingRenewalsCount > 0");

    // Named layers are lifted above a Settings page that is leaving, and no two tiers
    // may share a name.
    const globals = source('app/globals.css');
    for (const name of ['shell-dock', 'shell-dock-fade', 'shell-dock-add', 'shell-dock-list']) {
      expect(occurrences(mobileNav + holdList, `[view-transition-name:${name}]`), name).toBe(1);
      expect(globals).toContain(`::view-transition-group(${name})`);
    }

    expect(mobileTopBar).toContain('md:hidden sticky top-0');
    expect(mobileTopBar).toContain('titleForPath(pathname)');
    // The date subtitle was removed from the mobile top bar
    expect(mobileTopBar).not.toContain('subtitleForPath');
    expect(source('components/shell/NotificationsBell.tsx')).toContain('<SheetHeader title="Notifications"');
    expect(source('components/shell/NotificationsBell.tsx')).toContain('side="bottom"');
    expect(source('components/shell/ProfileMenu.tsx')).toContain('<SheetHeader title="Account"');
    expect(source('components/shell/ProfileMenu.tsx')).toContain('side="bottom"');

    expect(header).toContain('h-[68px] shrink-0 items-center gap-4 pl-7 pr-6');
    expect(header).toContain('w-[148px] shrink-0');
    expect(header).toContain('max-w-[400px]');
    // The search field is for desktop; ⌘K leaves the key alone where it does not show.
    expect(header).toContain('<label className="hidden min-[1025px]:flex');
    expect(header).toContain('searchRef.current?.offsetParent');
    expect(header).toContain('<NotificationsBell />');
    expect(header).toContain('<ProfileMenu displayName={displayName} />');
  });

  test('dashboard reflows to the v5 tablet prototype at md and restores desktop spans at lg', () => {
    const dashboard = source('app/(app)/dashboard/page.tsx');
    const chart = source('app/(app)/dashboard/DashboardChartSection.tsx');

    // KPI strip goes four-up from tablet (was lg-only)
    expect(dashboard).toContain('grid grid-cols-2 md:grid-cols-4');

    // Chart renders two variants: horizontal category bars below lg (mobile + tablet),
    // and the vertical pill-bars + Net-trend toggle from lg up. Only one is ever visible.
    expect(chart).toContain('col-span-12 md:col-span-6 lg:hidden');
    expect(chart).toContain('hidden lg:block col-span-12 lg:col-span-7');
    expect(chart).toContain('h-2.5 rounded-full overflow-hidden bg-secondary'); // horizontal bar track
    expect(chart).toContain('Net trend'); // desktop-only toggle
    // Both variants show only the top 4 categories and say so when more exist
    expect(chart).toContain('byCategory.slice(0, 4)');
    expect(chart).toContain('`Top ${topCats.length} of ${catCount}`');

    // Grid DOM order is the desktop order (Expenses 7 | Gauge 5, Renewals 5 | Recent 4 | AI 3).
    // Mobile: Renewals first (order-1), then Expenses, Gauge, Recent, Savings, AI.
    // Tablet pairs: Expenses|Gauge, Renewals|Recent, then AI and Savings as full-width rows.
    // lg:order-none restores DOM order for the desktop spans.
    expect(chart).toContain('lg:hidden order-2 md:order-1');
    expect(dashboard).toContain('col-span-12 md:col-span-6 lg:col-span-5 order-3 md:order-2 lg:order-none');
    expect(dashboard).toContain('col-span-12 md:col-span-6 lg:col-span-5 order-1 md:order-3 lg:order-none');
    expect(dashboard).toContain('col-span-12 md:col-span-6 lg:col-span-4 order-4 lg:order-none');

    // AI: slim full-width row on tablet, its own 3-col card on desktop. The Reminder card
    // is gone — it repeated the first Upcoming renewals row.
    expect(dashboard).toContain('col-span-12 lg:col-span-3 order-6 md:order-5 lg:order-none');
    expect(dashboard).toContain('md:flex-row md:items-center');
    expect(dashboard).not.toContain('Next renewal');

    // AI card shows an adaptation of its real state — never the prototype's hardcoded sentence
    expect(source('components/dashboard/AiCardStatus.tsx')).toContain('Generate fresh commentary on where the money went');
    expect(dashboard).not.toContain('tracking a strong net month');

    expect(chart).toContain('pt-9');
    expect(chart).toContain('h-[212px]');
    expect(chart).toContain('top-0 left-1/2 -translate-x-1/2');
  });

  test('transactions render dedicated mobile, tablet, and desktop ledger tiers', () => {
    const tx = source('components/transactions/TransactionsView.tsx');

    // Shared container; mobile padding below md, v5 padding from md up
    expect(tx).toContain('px-4 lg:px-7 pb-9 pt-1 max-w-[1320px] mx-auto');

    // Three breakpoint tiers, each gated by Tailwind visibility (no JS detection)
    expect(tx).toContain('<MobileTransactions');
    expect(tx).toContain('hidden md:block lg:hidden md:max-w-[920px] md:mx-auto');
    expect(tx).toContain('hidden lg:block');

    // Per-tier grids
    // Desktop narrows its fixed columns below xl, or the description gets no width at 1025px
    expect(tx).toContain(
      "'grid-cols-[64px_minmax(0,1fr)_140px_136px_100px_20px] xl:grid-cols-[110px_1fr_220px_150px_130px_36px]'",
    );
    expect(tx).toContain("const TABLET_GRID = 'grid-cols-[80px_1fr_190px_130px]'");

    // Tablet rows carry a 32px category avatar; desktop keeps the In-HUF column
    expect(tx).toContain('<CategoryAvatar name={tx.category.name} color={tx.category.color} size={32} />');

    // Desktop wraps its tier in the shared search frame so the controls stay on
    // a single non-wrapping row from 1024px: the full search field only appears
    // at xl, collapsing to the tablet/mobile search affordance until then. The
    // type toggle is bumped to 36px (h-9) so it matches the search/select height.
    expect(tx).toContain('<div className="flex h-full items-center gap-3 flex-nowrap">');
    expect(tx).toContain('hidden xl:flex items-center gap-2.5 h-9');
    expect(tx).toContain('xl:hidden shrink-0 [&>button]:w-9 [&>button]:h-9');
    // The search field gives way to long balances, so the strip never passes the ledger
    expect(tx).toContain('w-[240px] min-w-[120px] cursor-text');
    // Below xl there is no search field, so the category select gives way instead
    expect(tx).toContain('relative min-w-12 xl:shrink-0');
    expect(tx).toContain('appearance-none w-full max-w-[180px] truncate h-9');
    expect(tx).toContain('<Segmented className="shrink-0 [&>button]:h-[30px]"');

    // Shared month/net pill replaces the loose nav + plain-text net
    expect(tx).toContain('<MonthNetStrip');
    const strip = source('components/transactions/MonthNetStrip.tsx');
    expect(strip).toContain('bg-card border border-border/45');
    expect(strip).toContain("net >= 0 ? 'text-income' : 'text-expense'");
    expect(strip).toContain('hidden min-[1440px]:inline');

    // Mobile tier: 36px avatar rows + animated floating search overlay
    const mobile = source('components/transactions/MobileTransactions.tsx');
    expect(mobile).toContain('color={tx.category.color} size={36}');
    expect(mobile).toContain('Type to search ${monthLabel} by description, category or note');
    expect(mobile).toContain('aria-label="Search transactions"');

    // Tablet borrows the mobile animated search affordance so the type strip
    // and month/net strip can stay on one row through 768-1024px.
    expect(tx).toContain('TransactionSearchFrame');
    expect(tx).toContain('closedControls={(searchButton) => (');
    expect(tx).not.toContain('w-[196px] shrink-0 cursor-text');

    // Segmented control keeps the v5 desktop pill sizing and gains a 40px touch variant
    const segmented = source('components/ui/segmented.tsx');
    expect(segmented).toContain('h-[26px]');
    expect(segmented).toContain('h-[34px]');
  });

  test('recurring, settings, and supporting pages adopt v5 padding and grids', () => {
    const recurring = source('app/(app)/recurring/RecurringView.tsx');
    expect(recurring).toContain('px-4 lg:px-7 pb-9 pt-1');
    expect(recurring).toContain('<RecurringBudget');
    expect(recurring).toContain('<CommitmentsLane rules={rules}');
    // Archived: compact flat rows on mobile, grouped cards on md+
    expect(recurring).toContain('function ArchivedCompactRow');
    expect(recurring).toContain('mt-3 space-y-5 hidden md:block');
    const recurringBudget = source('app/(app)/recurring/RecurringBudget.tsx');
    expect(recurringBudget).toContain('md:grid-cols-[320px_minmax(0,1fr)]');
    expect(recurringBudget).not.toContain('min-[900px]:grid-cols');
    expect(recurringBudget).not.toContain('lg:grid-cols-[320px_1fr]');
    expect(recurringBudget).toContain('gap-3 min-[1025px]:gap-4');
    expect(recurringBudget).toContain('px-3.5 py-4 min-[1025px]:p-5');
    expect(recurringBudget).toContain('min-h-[112px] min-[1025px]:min-h-[150px]');
    expect(recurringBudget).toContain('text-[24px] min-[1025px]:text-[33px]');
    expect(recurringBudget).toContain('text-[11px] min-[1025px]:text-[15px] text-muted-foreground font-medium ml-1');
    // Committed card shows top 4 + Other; mobile shows the % inline (top-right)
    expect(recurringBudget).toContain('budget.expensesByCategory.slice(0, 4)');
    expect(recurringBudget).toContain('md:hidden tabular text-[34px]');
    // KPI hints have a short mobile variant; warning has no "next 7 days" chip
    expect(recurringBudget).toContain('After save + spend');
    expect(recurringBudget).toContain('due in 7 days');
    expect(recurringBudget).not.toContain('next 7 days');

    expect(source('app/(app)/settings/layout.tsx')).toContain('px-4 lg:px-7 pb-9 pt-1');
    const settings = source('app/(app)/settings/GeneralSettings.tsx');
    expect(settings).toContain('grid grid-cols-[auto_1fr_auto] lg:grid-cols-[auto_1fr_auto_auto_auto]');
    expect(settings).toContain('hidden lg:flex items-center gap-0.5');
    expect(settings).toContain('hidden lg:block w-[150px]');
    expect(settings).toContain('lg:hidden px-1 pb-3.5');

    expect(source('app/(app)/renewals/RenewalsView.tsx')).toContain('px-4 lg:px-7 pb-9 pt-1');
    expect(source('app/(app)/categories/CategoriesView.tsx')).toContain('px-4 lg:px-7 pb-9 pt-1');
    expect(source('app/(app)/insights/page.tsx')).toContain('px-4 lg:px-7 pb-9 pt-1');
  });

  test('settings subpages: sidebar tree above 1025px, section chips below', () => {
    const tree = source('components/shell/NavTree.tsx');
    expect(tree).toContain("from '@/components/ui/collapsible'");
    expect(source('components/shell/Sidebar.tsx')).toContain('<NavTreeItem');
    // The collapsed 76px rail keeps a single icon; only the open drawer nests.
    expect(source('components/shell/TabletRail.tsx')).toContain('item.children && !collapsed');

    const chips = source('app/(app)/settings/SettingsSectionNav.tsx');
    expect(chips).toContain('min-[1025px]:hidden');
    expect(chips).toContain('h-11 md:h-10');
    expect(chips).not.toContain('innerWidth');
    expect(source('app/(app)/settings/layout.tsx')).toContain('<SettingsSectionNav />');
  });

  test('transaction form keeps touch-sized toggles but uniform-height inputs', () => {
    const form = source('components/transactions/TransactionForm.tsx');

    expect(form).toContain("useIsMobile('(max-width: 1024px)'");
    expect(form).toContain("side={useBottomSheet ? 'bottom' : 'right'}");
    // Size, corners and the X come from the shared sheet (tests/shared-look.test.ts)
    expect(form).toContain('<SheetHeader title=');
    // One title for every new entry, a withdrawal included
    expect(form).toContain("title={editingTx ? 'Edit transaction' : 'New transaction'}");
    // Type, date and category controls stay touch-sized on mobile/tablet, shrinking only at xl
    expect(form).toContain('h-10 xl:h-8');
    // Category pills are deliberately smaller; an invisible 6px above and below keeps the tap area at 44px
    const pills = source('components/finance/CategoryPills.tsx');
    expect(pills).toContain('h-8 px-3 xl:h-7 xl:px-2.5');
    expect(pills).toContain('before:-inset-y-[7px]');
    // The row is state, so scrolling to the selected pill waits for the sheet to mount it
    expect(pills).toContain('ref={setRow}');
    expect(pills).toContain('[row, ids, value]');
    expect(source('components/finance/AmountField.tsx')).toContain('<Select');
    expect(form).toContain('<DatePicker');
    // Amount first; the optional note comes after everything required
    expectBefore(form, 'id="tx-amount"', 'id="tx-description"');
    expectBefore(form, 'id="tx-description"', '<CategoryPills');
    expectBefore(form, '<CategoryPills', 'id="tx-date"');
    expectBefore(form, 'id="tx-date"', 'id="tx-note"');
    expectBefore(form, 'id="tx-note"', 'id="tx-log-early"');
  });

  test('recurring keeps tablet sheets and mobile rule list faithful to v5', () => {
    const recurring = source('app/(app)/recurring/RecurringView.tsx');

    expect(recurring).toContain('max-w-[920px] min-[1025px]:max-w-[1320px]');
    expect(recurring).toContain('space-y-5');
    expect(recurring).toContain('Subscriptions, installments, and recurring income.');
    expect(recurring).toContain('ruleCountLabel');
    expect(recurring).toContain('<RecurringForm');
    expect(recurring).toContain('function CompactRuleRow');
    // The mobile compact card is wrapped in a md:hidden div so the 10-per-kind
    // pagination control can sit beneath it on phones only.
    expect(recurring).toContain('<div className="md:hidden">');
    expect(recurring).toContain('<CalmCard className="overflow-hidden">');
    expect(recurring).toContain("label: `Expenses • ${expenseRules.length}`");
    expect(recurring).toContain("label: `Income • ${incomeRules.length}`");
    expect(recurring).toContain("label: `Savings • ${savingsRules.length}`");
    expect(recurring).not.toContain("label: `Exp · ${expenseRules.length}`");
    expect(recurring).not.toContain("label: `Inc · ${incomeRules.length}`");
    expect(recurring).not.toContain("label: `Sav · ${savingsRules.length}`");
    expect(recurring).toContain('hidden md:grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-3 gap-4');
    // The v5 mobile "New rule" row was dropped: the empty state's button and the
    // bottom-bar FAB already cover it, so it was a third way to do one thing.
    expect(recurring).not.toContain('w-full inline-flex items-center justify-center gap-2 h-11 rounded-[12px]');
  });

  test('recurring rule form uses the transaction sheet shell, amount first', () => {
    const form = source('components/recurring/RecurringForm.tsx');

    expect(form).toContain("useIsMobile('(max-width: 1024px)'");
    expect(form).toContain("side={useBottomSheet ? 'bottom' : 'right'}");
    // Size, corners and the X come from the shared sheet (tests/shared-look.test.ts)
    expect(form).toContain('<SheetHeader title=');
    expectBefore(form, '<AmountField', '<CategoryPills');
    expectBefore(form, '<CategoryPills', 'label="Repeats every"');
    expectBefore(form, 'label="Repeats every"', 'label="Installment plan"');
  });

  test('focused v5 polish contracts stay in place across supporting screens', () => {
    const timeline = source('components/finance/TimelineStrip.tsx');
    expect(timeline).toContain('calm-card p-6');
    expect(timeline).toContain('text-[11px] mono uppercase tracking-[0.12em]');
    expect(timeline).toContain('Math.min(98');
    expect(timeline).toContain('boxShadow: \'0 0 0 3px hsl(var(--card))\'');

    const categories = source('app/(app)/categories/CategoriesView.tsx');
    // 4e7eeff removed the fixed max-w-[860px] inner column so categories now
    // flows in the shared responsive page container.
    expect(categories).toContain('max-w-[1320px] mx-auto');
    expect(categories).toContain('text-[11px] mono uppercase tracking-[0.12em]');
    expect(categories).toContain('kindLabel(category.kind)');
    expect(categories).not.toContain('category.color.toUpperCase()');

    const insights = source('app/(app)/insights/page.tsx');
    expect(insights).toContain('max-w-[860px]');

    for (const file of ['GeneralSettings', 'AiSettings', 'SecuritySettings', 'DataSettings']) {
      const settings = source(`app/(app)/settings/${file}.tsx`);
      expect(settings).toContain('calm-card p-6');
      expect(settings).not.toContain('Loader2');
      expect(settings).not.toContain('animate-spin');
    }
  });
});
