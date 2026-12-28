'use client';

import {
  startTransition, useEffect, useMemo, useOptimistic, useRef, useState,
  type MouseEvent, type PointerEvent,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PrefetchKind } from 'next/dist/client/components/router-reducer/router-reducer-types';
import { LayoutGrid, List, Repeat, PiggyBank, Plus, Menu, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmtAnchor, fmtDate } from '@/lib/format';
import { UNFOLDED, TOP_ZONE, foldOnScroll, unfoldHere } from '@/lib/nav/fold';
import { typeGlyph } from '@/lib/transactions/type';
import { paidAmountText } from '@/components/transactions/rows';
import { useFabContext } from '@/components/providers/fab-context';
import { useTransactionSheet, type EditingTx } from '@/components/providers/sheet-context';
import { MobileNavList, type HoldItem } from '@/components/shell/MobileNavList';
import { NAV, hrefFor, navIdForPath } from '@/components/shell/nav';

// Four destinations and More. Dashboard reads "Home" here, as phone tab bars do.
const TABS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: List },
  { id: 'recurring', label: 'Recurring', icon: Repeat },
  { id: 'savings', label: 'Savings', icon: PiggyBank },
];
const MORE_TAB = TABS.length;

const MORE_IDS = new Set(['renewals', 'categories', 'insights', 'settings']);
const MORE = NAV.filter((item) => MORE_IDS.has(item.id));

// Glyphs that enclose a shape fill in when lit; the line-only ones just thicken.
const SOLID = new Set(['dashboard', 'savings', 'categories', 'insights']);

const HOLD_MS = 340;
/** How far off the bar a finger can stray before letting go does nothing. */
const STRAY = 48;
const LIST_ID = 'mobile-nav-list';
/** `Touch.press` while a held finger is over Close, right of the last tab. */
const ON_CLOSE = -2;

type Category = { name: string; color: string };

/** What the held tabs list. Serialised by the app layout, a few rows each. */
export interface NavShortcuts {
  recent: (EditingTx & { category: Category })[];
  rules: { id: string; name: string; nextDue: string; category: Category }[];
  pots: (Category & { id: string; balance: number })[];
  anchorCurrency: string;
}

interface MobileNavProps {
  onAdd: () => void;
  upcomingRenewalsCount?: number;
  shortcuts: NavShortcuts;
}

interface Touch {
  /** Tab under the finger, `ON_CLOSE`, or -1. */
  press: number;
  /** The hold list, the tab it belongs to, and the row the finger is over. */
  open: boolean;
  tab: number;
  hover: number;
  /** The halo or the list was already showing, so it moves instead of appearing. */
  slide: boolean;
}

const AT_REST: Touch = { press: -1, open: false, tab: 1, hover: -1, slide: false };

/**
 * The phone's tab bar: icons in one row beside a round Add. Slide along it to
 * switch, hold a tab for what is recent there (Add is then its Close), and
 * scroll down to fold it into the current tab, so the page keeps the room.
 */
export function MobileNav({ onAdd, upcomingRenewalsCount = 0, shortcuts }: MobileNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { fabAction, requestRule } = useFabContext();
  const { openNew, openNewOfType, openEdit } = useTransactionSheet();

  // The tapped tab lights at once and stays lit until its page lands; React puts
  // the real one back if the navigation never does.
  const [activeId, showAsActive] = useOptimistic(navIdForPath(pathname));
  const activeIndex = TABS.findIndex((tab) => tab.id === activeId);
  const active = activeIndex < 0 ? MORE_TAB : activeIndex;
  const deepItem = MORE.find((item) => item.id === activeId);

  const [touch, setTouch] = useState<Touch>(AT_REST);
  const [folded, setFolded] = useState(false);

  const nav = useRef<HTMLElement>(null);
  // Pointer events can outrun a render, so the handlers read these instead.
  const live = useRef<Touch>(AT_REST);
  const fold = useRef(UNFOLDED);
  const holding = useRef(false);
  const openedBefore = useRef(-1);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** A pointer already did what the click that follows it would do. */
  const handled = useRef(0);

  const lists = useMemo<HoldItem[][]>(() => {
    const { recent, rules, pots, anchorCurrency } = shortcuts;
    return [
      [],
      [
        ...recent.map((tx) => ({
          key: tx.id,
          label: tx.description,
          meta: `${typeGlyph(tx.type)}${paidAmountText(tx)}`,
          lead: { category: tx.category },
          run: () => openEdit(tx),
        })),
        { key: 'new', label: 'New transaction', run: openNew },
      ],
      [
        ...rules.map((rule) => ({
          key: rule.id,
          label: rule.name,
          meta: fmtDate(rule.nextDue, { short: true }),
          lead: { category: rule.category },
          to: { id: 'recurring', href: '/recurring' },
          run: () => requestRule(rule.id),
        })),
        { key: 'new', label: 'New rule', to: { id: 'recurring', href: '/recurring' }, run: () => requestRule('new') },
      ],
      // A deposit needs a pot to go into.
      pots.length === 0 ? [] : [
        ...pots.map((pot) => ({
          key: pot.id,
          label: pot.name,
          meta: fmtAnchor(pot.balance, anchorCurrency),
          lead: { category: pot },
          to: { id: 'savings', href: '/savings' },
        })),
        { key: 'new', label: 'New deposit', run: () => openNewOfType('SAVINGS') },
      ],
      MORE.map((item) => ({
        key: item.id,
        label: item.label,
        meta: item.id === 'renewals' && upcomingRenewalsCount > 0 ? `${upcomingRenewalsCount} due` : undefined,
        lead: { icon: item.icon },
        to: { id: item.id, href: hrefFor(item) },
        current: item.id === activeId,
      })),
    ];
  }, [shortcuts, upcomingRenewalsCount, activeId, openEdit, openNew, openNewOfType, requestRule]);

  function update(patch: Partial<Touch>) {
    live.current = { ...live.current, ...patch };
    setTouch(live.current);
  }

  function shut() {
    clearTimeout(holdTimer.current);
    update({ open: false, press: -1, hover: -1, slide: false });
  }

  function focusTab() {
    nav.current?.querySelector<HTMLElement>(`[data-tab="${live.current.tab}"]`)?.focus({ preventScroll: true });
  }

  function unfold() {
    fold.current = unfoldHere(fold.current);
    setFolded(false);
  }

  useEffect(() => {
    const onScroll = () => {
      const page = document.documentElement;
      const next = foldOnScroll(fold.current, window.scrollY, page.scrollHeight - page.clientHeight);
      if (next.folded !== fold.current.folded) setFolded(next.folded);
      fold.current = next;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // A new page starts at the top with the bar open and nothing over it.
  useEffect(() => {
    fold.current = UNFOLDED;
    live.current = { ...AT_REST, tab: live.current.tab };
    setFolded(false);
    setTouch(live.current);
    return () => clearTimeout(holdTimer.current);
  }, [pathname]);

  useEffect(() => {
    if (!touch.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      live.current = { ...live.current, open: false, press: -1, hover: -1, slide: false };
      setTouch(live.current);
      focusTab();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [touch.open]);

  function go(id: string, href: string) {
    unfold();
    startTransition(() => {
      showAsActive(id);
      router.push(href);
    });
  }

  /** Loads a tab's page while the finger is still down, so letting go finds it on its way. */
  function warm(tab: number) {
    const target = TABS[tab];
    if (!target || folded || target.id === activeId) return;
    router.prefetch(`/${target.id}`, { kind: PrefetchKind.FULL });
  }

  function reveal(tab: number) {
    if (lists[tab].length === 0) return;
    update({ slide: live.current.open, open: true, tab, press: tab, hover: -1 });
  }

  function choose(tab: number) {
    if (tab === MORE_TAB) return reveal(MORE_TAB);
    shut();
    const { id } = TABS[tab];
    if (id !== activeId) return go(id, `/${id}`);
    // The tab you are on goes back to the top, and from there to its plain
    // page, so an old month on Transactions is still one tap from this one.
    if (window.scrollY > TOP_ZONE) {
      unfold();
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    } else if (window.location.search) {
      router.push(`/${id}`);
    }
  }

  function pick(item: HoldItem) {
    shut();
    item.run?.();
    if (item.to && item.to.href !== pathname) go(item.to.id, item.to.href);
  }

  function arm(tab: number) {
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => reveal(tab), HOLD_MS);
  }

  /** The tab at a point, Close beside an open list, or -1 once the finger has clearly left the bar. */
  function tabAt(e: PointerEvent): number {
    const box = nav.current!.getBoundingClientRect();
    if (e.clientY < box.top - STRAY || e.clientY > box.bottom + STRAY) return -1;
    if (live.current.open && e.clientX > box.right) return ON_CLOSE;
    if (folded) return active;
    return Math.max(0, Math.min(MORE_TAB, Math.floor(((e.clientX - box.left) / box.width) * (MORE_TAB + 1))));
  }

  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (e.button !== 0 || !e.isPrimary || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    holding.current = true;
    openedBefore.current = live.current.open ? live.current.tab : -1;
    const tab = tabAt(e);
    update({ open: false, press: tab, slide: false });
    arm(tab);
    warm(tab);
  }

  function onPointerMove(e: PointerEvent<HTMLElement>) {
    if (!holding.current) return;
    const now = live.current;
    if (now.open) {
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-hold-item]');
      const hover = row ? Number(row.dataset.holdItem) : -1;
      if (hover !== now.hover) update({ hover });
      // On the list, or in the gap on the way to it.
      if (hover >= 0 || e.clientY < e.currentTarget.getBoundingClientRect().top) {
        if (now.press === ON_CLOSE) update({ press: -1 });
        return;
      }
    }
    const tab = tabAt(e);
    if (tab === live.current.press) return;
    if (tab < 0) {
      clearTimeout(holdTimer.current);
      update({ press: tab });
    } else if (now.open && lists[tab].length > 0) {
      reveal(tab);
    } else {
      update({ press: tab, open: false, slide: now.press >= 0 });
      arm(tab);
    }
  }

  function onPointerUp() {
    if (!holding.current) return;
    holding.current = false;
    handled.current = performance.now();
    clearTimeout(holdTimer.current);
    const now = live.current;
    if (now.open) {
      // Letting go on a row picks it and on Close shuts it; anywhere else leaves the list up.
      if (now.press === ON_CLOSE) shut();
      else if (now.hover >= 0) pick(lists[now.tab][now.hover]);
    } else if (now.press < 0) {
      shut();
    } else if (folded) {
      shut();
      if (openedBefore.current < 0) unfold();
    } else if (now.press === MORE_TAB && openedBefore.current === MORE_TAB) {
      shut();
    } else {
      choose(now.press);
    }
  }

  function onPointerCancel() {
    holding.current = false;
    shut();
  }

  // Keyboards and screen readers click without a pointer; those reach the links
  // and the button as they are.
  function onClickCapture(e: MouseEvent) {
    if (e.detail === 0 || performance.now() - handled.current > 500) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function onContextMenu(e: MouseEvent) {
    const tab = (e.target as Element).closest<HTMLElement>('[data-tab]')?.dataset.tab;
    if (tab === undefined) return;
    e.preventDefault();
    if (!holding.current) reveal(Number(tab));
  }

  const haloOn = !folded && touch.press >= 0;

  function tabProps(i: number, id: string, label: string) {
    const on = i === active;
    const lit = on || (touch.open && touch.tab === i);
    return {
      'data-tab': i,
      draggable: false,
      'aria-label': folded && on ? `Show navigation, ${label}` : label,
      'aria-current': on ? ('page' as const) : undefined,
      className: cn(
        'relative flex h-14 items-center justify-center rounded-[28px] outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
        lit ? 'text-foreground' : 'text-muted-foreground',
        folded && (on ? 'pointer-events-auto' : 'pointer-events-none'),
      ),
      style: {
        // Everything moves toward the plate at the left; only the current icon arrives.
        transform: folded
          ? `translateX(calc(${on ? '28px' : '12.6px'} - ${(i + 0.5) * (on ? 100 : 45)}%)) scale(${on ? (touch.press === i ? 0.9 : 1) : 0.7})`
          : `translateX(0) scale(${touch.press === i ? 0.9 : 1})`,
        opacity: folded && !on ? 0 : 1,
        transition: `color 180ms ease, opacity ${folded ? '120ms ease' : `200ms ease ${Math.abs(i - active) * 28}ms`}, transform 420ms var(--ease-spring)`,
      },
      glyph: { lit, solid: SOLID.has(id) },
    };
  }

  const listTab = touch.tab;
  const listLabel = listTab === MORE_TAB ? 'More pages' : `${TABS[listTab].label} shortcuts`;
  const { glyph: moreGlyph, ...moreProps } = tabProps(
    MORE_TAB,
    deepItem?.id ?? 'more',
    deepItem ? `More, ${deepItem.label}` : 'More',
  );

  return (
    <>
      {/* Content dissolves into the bar instead of ending in a hard cut; folded, less of it needs to. */}
      <div
        aria-hidden
        className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-30 [view-transition-name:shell-dock-fade] h-[calc(150px+env(safe-area-inset-bottom))] bg-[linear-gradient(to_top,hsl(var(--background))_calc(63px+env(safe-area-inset-bottom)),hsl(var(--background)/0))]"
        style={{
          transform: folded && !touch.open ? 'translateY(56px)' : 'translateY(0)',
          transition: 'transform 360ms var(--ease-out-quint)',
        }}
      />

      <button
        type="button"
        aria-label="Close menu"
        tabIndex={-1}
        inert={!touch.open}
        onClick={shut}
        className={cn(
          'md:hidden fixed inset-0 z-30 touch-none bg-background/70 transition-opacity duration-200',
          touch.open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <nav
        ref={nav}
        aria-label="Main navigation"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={onClickCapture}
        onContextMenu={onContextMenu}
        // Tabbing into a folded bar would focus tabs nobody can see.
        onFocus={(e) => { if (folded && e.target.matches(':focus-visible')) unfold(); }}
        className={cn(
          'md:hidden fixed z-40 left-[max(env(safe-area-inset-left),0.875rem)] right-[calc(max(env(safe-area-inset-right),0.875rem)+66px)] bottom-[calc(env(safe-area-inset-bottom)+1.125rem)] grid h-14 grid-cols-5 touch-none [view-transition-name:shell-dock]',
          folded && 'pointer-events-none',
        )}
      >
        {/* The plate the bar folds into. Its track is as wide as the bar, so it starts under the current tab. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: folded ? 1 : 0,
            transform: folded ? 'translateX(0)' : `translateX(calc(${(active + 0.5) * 20}% - 28px))`,
            transition: 'transform 420ms var(--ease-spring), opacity 180ms ease',
          }}
        >
          <span
            className="block size-14 rounded-full border border-border bg-card/85 shadow-pb-3 backdrop-blur-xl"
            style={{
              transform: `scale(${!folded ? 0.7 : touch.press >= 0 ? 0.94 : 1})`,
              transition: 'transform 420ms var(--ease-spring)',
            }}
          />
        </span>
        {/* The halo under the finger. It holds its place while it fades. */}
        <Halo on={haloOn} tab={touch.press} slide={touch.slide} />

        {TABS.map(({ id, label, icon: Icon }, i) => {
          const showDot = id === 'recurring' && upcomingRenewalsCount > 0 && i !== active;
          const { glyph, ...props } = tabProps(i, id, showDot ? `${label}, ${upcomingRenewalsCount} due soon` : label);
          return (
            <Link key={id} href={`/${id}`} {...props}>
              <Glyph icon={Icon} {...glyph}>
                {id === 'recurring' && upcomingRenewalsCount > 0 && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute -top-1 -right-1 size-1.5 rounded-full bg-warning transition-opacity duration-150',
                      glyph.lit && 'opacity-0',
                    )}
                  />
                )}
              </Glyph>
            </Link>
          );
        })}

        <button
          type="button"
          aria-expanded={touch.open && touch.tab === MORE_TAB}
          aria-controls={LIST_ID}
          onClick={() => (live.current.open ? shut() : reveal(MORE_TAB))}
          {...moreProps}
        >
          <Glyph icon={deepItem?.icon ?? Menu} {...moreGlyph} />
        </button>
      </nav>

      <MobileNavList
        id={LIST_ID}
        label={listLabel}
        items={lists[listTab]}
        open={touch.open}
        tab={listTab}
        folded={folded}
        slide={touch.slide}
        hover={touch.hover}
        onPick={pick}
      />

      {/* While a list is open the plus turns into its Close, so the corner is never empty. */}
      <div className="md:hidden fixed z-40 right-[max(env(safe-area-inset-right),0.875rem)] bottom-[calc(env(safe-area-inset-bottom)+1.125rem)] [view-transition-name:shell-dock-add]">
        <button
          type="button"
          onClick={(e) => {
            if (!touch.open) return (fabAction ?? onAdd)();
            shut();
            // From the keyboard, a second Enter should not land on Add.
            if (e.detail === 0) focusTab();
          }}
          aria-label={touch.open ? 'Close list' : 'Add transaction'}
          className={cn(
            'motion-press relative grid size-14 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            touch.open ? 'text-foreground' : 'text-primary-foreground',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute inset-0 rounded-full border border-border shadow-pb-3',
              touch.press === ON_CLOSE ? 'bg-accent' : 'bg-card',
            )}
            style={{
              opacity: touch.open ? 1 : 0,
              transform: `scale(${touch.press === ON_CLOSE ? 1.1 : 1})`,
              transition: 'opacity 160ms ease, background-color 120ms ease, transform 420ms var(--ease-spring)',
            }}
          />
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary"
            style={{
              opacity: touch.open ? 0 : 1,
              transform: `scale(${touch.open ? 0.72 : 1})`,
              transition: 'opacity 180ms ease, transform 320ms var(--ease-out-quint)',
            }}
          />
          <Plus
            aria-hidden
            className="relative size-6"
            style={{
              transform: `rotate(${touch.open ? 135 : 0}deg)`,
              transition: 'transform 460ms var(--ease-spring), color 180ms ease',
            }}
          />
        </button>
      </div>
    </>
  );
}

function Halo({ on, tab, slide }: { on: boolean; tab: number; slide: boolean }) {
  // Once released there is no tab under the finger, so it fades where it last was.
  const [last, setLast] = useState(tab);
  if (tab >= 0 && tab !== last) setLast(tab);
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-y-[5px] left-0 w-1/5 px-[3px]"
      style={{
        opacity: on ? 1 : 0,
        transform: `translateX(${Math.max(last, 0) * 100}%) scale(${on ? 1 : 0.7})`,
        transition: on
          ? slide ? 'transform 300ms var(--ease-spring), opacity 120ms ease' : 'opacity 160ms ease'
          : 'opacity 160ms ease, transform 220ms ease',
      }}
    >
      <span className="block h-full rounded-full bg-foreground/10" />
    </span>
  );
}

function Glyph({ icon: Icon, lit, solid, children }: {
  icon: LucideIcon;
  lit: boolean;
  solid: boolean;
  children?: React.ReactNode;
}) {
  return (
    <span className="relative">
      <Icon
        aria-hidden
        className="block size-[23px] transition-[stroke-width,fill-opacity] duration-200"
        fill={solid ? 'currentColor' : 'none'}
        style={{ strokeWidth: lit ? 2.5 : 1.9, fillOpacity: lit ? 1 : 0 }}
      />
      {children}
    </span>
  );
}
