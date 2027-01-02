'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BellPanel } from '@/components/bell/BellPanel';
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle, PopoverDescription, POPOVER_PANEL, POPOVER_TITLE } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent, SheetHeader } from '@/components/ui/sheet';
import { useNotifications } from '@/components/providers/notifications-context';
import { useIsMobile } from '@/lib/hooks/use-is-mobile';

export function NotificationsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const isMobile = useIsMobile();
  const { list, dueCount, hasNew, markShown, panelOpened } = useNotifications();

  useEffect(() => {
    if (!open) return;
    return panelOpened();
  }, [open, panelOpened]);

  // Read once it has closed, not as it opens: what you came to see stays under New until then.
  const closed = (isOpen: boolean) => { if (!isOpen) markShown(); };
  const kept = list.items.length + list.readCount > 0 ? 'Kept for 90 days' : undefined;

  const triggerProps = {
    ref: trigger,
    'aria-label': hasNew ? 'Notifications, something new' : 'Notifications',
    className: cn(
      'size-11 rounded-full flex items-center justify-center relative border shell-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current',
      className,
    ),
    children: (
      <>
        <Bell className="size-[18px]" />
        {hasNew && <span className="absolute top-[9px] right-[10px] size-[9px] rounded-full bg-warning ring-2 ring-(--bar)" />}
      </>
    ),
  };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen} onOpenChangeComplete={closed}>
        <SheetTrigger {...triggerProps} />
        <SheetContent side="bottom" className="min-h-[64dvh] [--row-on:color-mix(in_srgb,hsl(var(--foreground))_4%,var(--row))] [--row:hsl(var(--card))]">
          <SheetHeader title="Notifications" description={kept} />
          <BellPanel />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen} onOpenChangeComplete={closed}>
      <PopoverTrigger {...triggerProps} />
      <PopoverContent
        // The header and not the bell, so that it lines up with the toast and the page's edge.
        anchor={() => trigger.current?.closest('header') ?? trigger.current}
        align="end"
        alignOffset={28}
        sideOffset={0}
        className={cn(POPOVER_PANEL, 'max-h-[calc(100dvh-92px)] w-[400px] origin-[calc(100%-92px)_-20px] pt-[18px] duration-[280ms] ease-[cubic-bezier(.22,1,.36,1)] [--row-on:var(--notice-hover)] [--row:var(--notice)] data-[side=bottom]:slide-in-from-top-0 data-open:zoom-in-60 data-closed:duration-100')}
      >
        <div className="shrink-0 px-5 pb-2">
          <PopoverTitle className={POPOVER_TITLE}>Notifications</PopoverTitle>
          {kept && <PopoverDescription className="text-[12.5px] leading-[18px] text-notice-ink">{kept}</PopoverDescription>}
        </div>
        <BellPanel />
      </PopoverContent>
    </Popover>
  );
}
