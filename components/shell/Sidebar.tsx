'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { LogoMark } from '@/components/shell/LogoMark';
import { AddHint, NAV_ROW, NAV_ROW_OFF, NAV_ROW_ON, NavPill, RenewalsBadge } from '@/components/shell/NavPill';
import { NAV, hrefFor, navIdForPath, navIndexForPath, subNavIdForPath } from '@/components/shell/nav';
import { NavTreeItem } from '@/components/shell/NavTree';

interface SidebarProps {
  upcomingRenewalsCount?: number;
  onQuickAdd?: () => void;
  className?: string;
}

// Desktop sidebar (lg+): 224px, on the page's own colour. In a short window the
// menu scrolls and Add stays put.
export function Sidebar({ upcomingRenewalsCount = 0, onQuickAdd, className }: SidebarProps) {
  const pathname = usePathname();
  const activeId = navIdForPath(pathname);
  const activeChildId = subNavIdForPath(pathname);

  return (
    <aside className={cn('w-[224px] shrink-0 flex-col bg-background px-3 pt-5 pb-4', className)}>
      {/* Brand */}
      <div className="flex h-7 shrink-0 items-center gap-2.5 pl-3.5">
        <LogoMark size={24} className="text-primary" />
        <span className="text-[15px] font-semibold tracking-tight">Pocketbook</span>
      </div>

      {/* Nav. The negative margin keeps the pill's shadow out of the scroll box's edge. */}
      <nav className="-mx-3 mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-1">
        <div className="relative flex flex-col gap-1">
          <NavPill index={navIndexForPath(pathname)} />
          {NAV.map((item) => {
            const active = activeId === item.id;
            const Icon = item.icon;
            if (item.children) {
              return (
                <NavTreeItem
                  key={item.id}
                  item={item}
                  active={active}
                  activeChildId={activeChildId}
                  rowClassName="pl-[17px]"
                  listClassName="ml-[26px]"
                />
              );
            }
            return (
              <Link
                key={item.id}
                href={hrefFor(item)}
                aria-current={active ? 'page' : undefined}
                className={cn(NAV_ROW, 'gap-3 pl-[17px] pr-3', active ? NAV_ROW_ON : NAV_ROW_OFF)}
              >
                <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} />
                <span className="flex-1">{item.label}</span>
                {item.id === 'renewals' && upcomingRenewalsCount > 0 && <RenewalsBadge count={upcomingRenewalsCount} />}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Add transaction — shell-owned primary action with N hint */}
      <Button onClick={onQuickAdd} aria-label="Add transaction (N)" className="mt-2 w-full shrink-0">
        <Plus className="size-[18px]" />
        <span>Add transaction</span>
        <AddHint />
      </Button>
    </aside>
  );
}
