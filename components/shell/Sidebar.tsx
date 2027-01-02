'use client';

import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { usePageMove } from '@/components/providers/page-move-context';
import { LogoMark } from '@/components/shell/LogoMark';
import { AddHint, NAV_ROW, NAV_ROW_OFF, NAV_ROW_ON, NavLabel, NavPill } from '@/components/shell/NavPill';
import { PageLink } from '@/components/shell/PageLink';
import { NAV, navIdForPath, navIndexForPath } from '@/components/shell/nav';
import type { Countdown } from '@/lib/recurring/countdown';

interface SidebarProps {
  /** What is due within 3 days, under Recurring. */
  coming?: Countdown | null;
  onQuickAdd?: () => void;
  className?: string;
}

// Desktop sidebar (lg+): 224px, on the page's own colour. In a short window the
// menu scrolls and Add stays put.
export function Sidebar({ coming = null, onQuickAdd, className }: SidebarProps) {
  const { at } = usePageMove();
  const activeId = navIdForPath(at);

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
                aria-label={note ? `${item.label}, ${note.spoken}` : undefined}
                className={cn(NAV_ROW, 'gap-3 pl-[17px] pr-3', active ? NAV_ROW_ON : NAV_ROW_OFF)}
              >
                <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} />
                <NavLabel label={item.label} note={note?.text} />
              </PageLink>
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
