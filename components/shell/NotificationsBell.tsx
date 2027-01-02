'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Bell, CalendarDays, Check, CircleAlert, Wand2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent, SheetHeader } from '@/components/ui/sheet';
import { useNotifications } from '@/components/providers/notifications-context';
import { whenText } from '@/lib/bell/text';
import type { NoticeKind } from '@/lib/bell/types';
import { useIsMobile } from '@/lib/hooks/use-is-mobile';

const ICONS: Record<NoticeKind, LucideIcon> = { ADDED: Check, DONE: Check, QUESTION: Wand2, ERROR: CircleAlert };

export function NotificationsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const { list: { items }, dueCount, hasNew, markShown, panelOpened } = useNotifications();
  const now = new Date();

  useEffect(() => {
    if (!open) return;
    return panelOpened();
  }, [open, panelOpened]);

  function onOpenChange(o: boolean) {
    setOpen(o);
    if (o) markShown();
  }

  const triggerClasses = cn(
    'size-11 rounded-full flex items-center justify-center relative shell-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current',
    className,
  );

  const triggerInner: ReactNode = (
    <>
      <Bell className="size-[18px]" />
      {hasNew && <span className="absolute top-[11px] right-[12px] w-1.5 h-1.5 rounded-full bg-expense" />}
    </>
  );

  const header = (
    <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
      <span className="text-[13px] font-semibold tracking-tight">Notifications</span>
      <span className="text-[10.5px] mono text-muted-foreground">Kept for 90 days</span>
    </div>
  );

  const row = (id: string, Icon: LucideIcon, title: string, detail: string | null, time: string, error = false) => (
    <div key={id} className="flex items-start gap-2.5 px-4 max-md:px-5 py-[9px] border-t border-border/40">
      <span
        className={cn(
          'w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-px',
          error ? 'bg-destructive/15 text-destructive' : 'bg-secondary text-muted-foreground',
        )}
      >
        <Icon className="w-3 h-3" />
      </span>
      <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
        <span className="block text-[12.5px] leading-snug">{title}</span>
        <span className="block text-[11px] text-muted-foreground mt-0.5 tabular">{detail && `${detail} · `}{time}</span>
      </span>
    </div>
  );

  const list = (
    <div className="pb-1.5 max-h-[60vh] md:max-h-[320px] overflow-auto">
      {dueCount > 0 && row('due', CalendarDays, `${dueCount} recurring payment${dueCount === 1 ? '' : 's'}`, 'Due in the next 7 days', 'Today')}
      {items.map((it) => row(it.id, ICONS[it.kind], it.title, it.detail ?? it.place, whenText(it.at, now), it.kind === 'ERROR'))}
    </div>
  );

  const empty = (
    <div className="px-4 max-md:px-5 pb-4 text-[12px] text-muted-foreground">Nothing yet. What you add or change is kept here.</div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger aria-label="Notifications" className={triggerClasses}>
          {triggerInner}
        </SheetTrigger>
        <SheetContent
          side="bottom"
          className="pb-[max(env(safe-area-inset-bottom),0.75rem)]"
        >
          <SheetHeader title="Notifications" description="Kept for 90 days" />
          {items.length + dueCount === 0 ? empty : list}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger aria-label="Notifications" className={triggerClasses}>
        {triggerInner}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[316px] p-0 gap-0 rounded-[14px] overflow-hidden shadow-pb-2"
      >
        {header}
        {items.length + dueCount === 0 ? empty : list}
      </PopoverContent>
    </Popover>
  );
}
