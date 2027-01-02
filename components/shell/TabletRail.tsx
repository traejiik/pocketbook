'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Plus, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { usePageMove } from '@/components/providers/page-move-context';
import { LogoMark } from '@/components/shell/LogoMark';
import { AddHint, NAV_ROW, NAV_ROW_OFF, NAV_ROW_ON, NavLabel, NavPill } from '@/components/shell/NavPill';
import { PageLink } from '@/components/shell/PageLink';
import { NAV, navIdForPath, navIndexForPath } from '@/components/shell/nav';
import type { Countdown } from '@/lib/recurring/countdown';

interface TabletRailProps {
  /** What is due within 3 days: a dot on the rail, words in the drawer. */
  coming?: Countdown | null;
  onQuickAdd?: () => void;
  className?: string;
}

/**
 * Tablet icon rail (md–lg): 76px of labelled icons that opens to a 248px drawer.
 *
 * The drawer floats *over* the page rather than widening in flow. Pushing the
 * content used to leave 536–792px for layouts built for more, which crushed the
 * KPI strips and toolbars. Floating keeps the page at its full width, so opening
 * the rail can never reflow what you are reading. It is a transient drawer:
 * it closes on navigation, on Escape, and when the scrim is clicked, and its
 * state is deliberately not remembered — a remembered open drawer would scrim
 * the app on every load.
 *
 * The rail never changes width. The drawer is a second, fixed-width layer above
 * it that is revealed with opacity + transform only, so opening it does no layout
 * work and labels never appear before there is room for them. Drawer rows are
 * padded so every icon sits exactly where it sits on the rail.
 */
export function TabletRail({ coming = null, onQuickAdd, className }: TabletRailProps) {
  const { at } = usePageMove();
  const [collapsed, setCollapsed] = useState(true);
  const railToggleRef = useRef<HTMLButtonElement>(null);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const firstRender = useRef(true);

  // Close at the tap: the drawer covers the page it leads to.
  useEffect(() => { setCollapsed(true); }, [at]);

  useEffect(() => {
    if (collapsed) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCollapsed(true); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collapsed]);

  // Opening makes the rail inert and closing makes the drawer inert, which drops
  // focus on <body>. Hand it to the toggle on the layer that is now live — but only
  // when focus was in the rail/drawer (or already lost), never from elsewhere.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const active = document.activeElement;
    const inRail = !active || active === document.body || !!active.closest('[data-rail-panel]');
    if (inRail) (collapsed ? railToggleRef : drawerToggleRef).current?.focus();
  }, [collapsed]);

  const shared = { at, coming, onQuickAdd, onToggle: () => setCollapsed((c) => !c) };

  return (
    <>
      <button
        type="button"
        aria-label="Close navigation"
        data-rail-panel
        inert={collapsed}
        onClick={() => setCollapsed(true)}
        className={cn(
          'fixed inset-0 z-35 bg-black/45 transition-opacity duration-200 min-[1025px]:hidden',
          collapsed && 'pointer-events-none opacity-0',
        )}
      />
      <RailPanel {...shared} collapsed toggleRef={railToggleRef} className={cn('w-[76px]', className)} inert={!collapsed} />
      <RailPanel
        {...shared}
        collapsed={false}
        toggleRef={drawerToggleRef}
        inert={collapsed}
        className={cn(
          'w-[248px] rounded-r-[28px] shadow-pb-3 [transition:translate_300ms_cubic-bezier(.32,.72,0,1),opacity_200ms]',
          collapsed ? 'opacity-0 -translate-x-6 pointer-events-none' : 'opacity-100 translate-x-0',
          className,
        )}
      />
    </>
  );
}

interface RailPanelProps {
  collapsed: boolean;
  inert: boolean;
  /** The path the menu shows as current. */
  at: string;
  coming: Countdown | null;
  onQuickAdd?: () => void;
  onToggle: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
  className?: string;
}

function RailPanel({ collapsed, inert, at, coming, onQuickAdd, onToggle, toggleRef, className }: RailPanelProps) {
  const activeId = navIdForPath(at);

  return (
    <aside
      data-rail-panel
      inert={inert}
      aria-hidden={inert || undefined}
      className={cn(
        'absolute inset-y-0 left-0 z-40 flex-col bg-background px-4 pt-5 pb-4',
        className,
      )}
    >
      {/* Brand */}
      <div className={cn('flex h-7 shrink-0 items-center gap-2.5', collapsed ? 'justify-center' : 'pl-2.5')}>
        <LogoMark size={24} className="text-primary" />
        {!collapsed && <span className="text-[15px] font-semibold tracking-tight">Pocketbook</span>}
      </div>

      {/* Nav: scrolls in a short window, so Add stays in reach */}
      <nav className="-mx-4 mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1">
        <div className="relative flex flex-col gap-1">
          <NavPill index={navIndexForPath(at)} />
          {NAV.map((item) => {
            const active = activeId === item.id;
            const Icon = item.icon;
            const note = item.id === 'recurring' ? coming : null;
            return (
              <PageLink
                key={item.id}
                href={`/${item.id}`}
                aria-current={active ? 'page' : undefined}
                aria-label={note ? `${item.label}, ${note.spoken}` : item.label}
                title={collapsed ? item.label : undefined}
                className={cn(
                  NAV_ROW,
                  collapsed ? 'justify-center' : 'gap-3 pl-[13px] pr-3',
                  active ? NAV_ROW_ON : NAV_ROW_OFF,
                )}
              >
                <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} />
                {!collapsed && <NavLabel label={item.label} note={note?.text} />}
                {collapsed && note && (
                  <span
                    className={cn(
                      'absolute top-[9px] right-[9px] size-2 rounded-full bg-warning ring-2',
                      active ? 'ring-nav-current' : 'ring-background',
                    )}
                  />
                )}
              </PageLink>
            );
          })}
        </div>
      </nav>

      {/* Collapse toggle */}
      <button
        ref={toggleRef}
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        className={cn(NAV_ROW, NAV_ROW_OFF, 'mt-2 shrink-0', collapsed ? 'justify-center' : 'gap-3 px-[13px]')}
      >
        <ChevronLeft className={cn('size-[18px] shrink-0', collapsed && 'rotate-180')} />
        {!collapsed && <span>Collapse</span>}
      </button>

      {/* Add transaction */}
      <Button
        size={collapsed ? 'icon' : 'default'}
        onClick={onQuickAdd}
        aria-label="Add transaction (N)"
        className="mt-2 shrink-0"
      >
        <Plus className="size-[18px]" />
        {!collapsed && (
          <>
            <span>Add transaction</span>
            <AddHint />
          </>
        )}
      </Button>
    </aside>
  );
}
