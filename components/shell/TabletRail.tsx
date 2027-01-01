'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { LogoMark } from '@/components/shell/LogoMark';
import { AddHint, NAV_ROW, NAV_ROW_OFF, NAV_ROW_ON, NavPill, RenewalsBadge } from '@/components/shell/NavPill';
import { NAV, hrefFor, navIdForPath, navIndexForPath, subNavIdForPath } from '@/components/shell/nav';
import { NavTreeItem } from '@/components/shell/NavTree';

interface TabletRailProps {
  upcomingRenewalsCount?: number;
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
export function TabletRail({ upcomingRenewalsCount = 0, onQuickAdd, className }: TabletRailProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);
  const railToggleRef = useRef<HTMLButtonElement>(null);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const firstRender = useRef(true);

  // Close on navigation: the drawer covers the page it just navigated to.
  useEffect(() => { setCollapsed(true); }, [pathname]);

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

  const shared = { pathname, upcomingRenewalsCount, onQuickAdd, onToggle: () => setCollapsed((c) => !c) };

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
  pathname: string;
  upcomingRenewalsCount: number;
  onQuickAdd?: () => void;
  onToggle: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
  className?: string;
}

function RailPanel({ collapsed, inert, pathname, upcomingRenewalsCount, onQuickAdd, onToggle, toggleRef, className }: RailPanelProps) {
  const activeId = navIdForPath(pathname);
  const activeChildId = subNavIdForPath(pathname);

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
          <NavPill index={navIndexForPath(pathname)} />
          {NAV.map((item) => {
            const active = activeId === item.id;
            const Icon = item.icon;
            const showBadge = item.id === 'renewals' && upcomingRenewalsCount > 0;
            // The open drawer shows subpages as a tree; the 76px rail has no
            // room for one, so collapsed it stays a single icon.
            if (item.children && !collapsed) {
              return (
                <NavTreeItem
                  key={item.id}
                  item={item}
                  active={active}
                  activeChildId={activeChildId}
                  rowClassName="pl-[13px]"
                  listClassName="ml-[22px]"
                />
              );
            }
            return (
              <Link
                key={item.id}
                href={hrefFor(item)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={collapsed ? item.label : undefined}
                className={cn(
                  NAV_ROW,
                  collapsed ? 'justify-center' : 'gap-3 pl-[13px] pr-3',
                  active ? NAV_ROW_ON : NAV_ROW_OFF,
                )}
              >
                <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} />
                {!collapsed && <span className="flex-1">{item.label}</span>}
                {showBadge &&
                  (collapsed ? (
                    <span
                      className={cn(
                        'absolute top-[9px] right-[9px] size-2 rounded-full bg-warning ring-2',
                        active ? 'ring-nav-current' : 'ring-background',
                      )}
                    />
                  ) : (
                    <RenewalsBadge count={upcomingRenewalsCount} />
                  ))}
              </Link>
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
