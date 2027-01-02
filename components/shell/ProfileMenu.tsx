'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Sun, Moon, LogOut, ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import { signOut, useSession } from 'next-auth/react';
import { cn } from '@/lib/utils';
import { PICKER_OFF, PICKER_ON, PICKER_OPTION, PICKER_TRACK } from '@/components/ui/picker';
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle, PopoverDescription, POPOVER_PANEL, POPOVER_TITLE } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent, SheetHeader } from '@/components/ui/sheet';
import { useIsMobile } from '@/lib/hooks/use-is-mobile';

interface ProfileMenuProps {
  displayName?: string;
  showName?: boolean;
  className?: string;
}

export function ProfileMenu({ displayName = 'User', showName = true, className }: ProfileMenuProps) {
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const isMobile = useIsMobile();
  const trigger = useRef<HTMLButtonElement>(null);
  const label = useId();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => setMounted(true), []);

  const email = session?.user?.email ?? '';
  const initial = email.charAt(0).toUpperCase() || 'U';

  const triggerProps = {
    ref: trigger,
    'aria-label': 'Account menu',
    className: cn(
      'flex h-11 items-center gap-2 rounded-full border shell-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current',
      showName ? 'pr-3.5 pl-1.5' : 'w-11 justify-center',
      className,
    ),
    children: showName ? (
      <>
        <span className="flex size-8 items-center justify-center rounded-full bg-current/12 text-[13px] font-semibold">
          <span>{initial}</span>
        </span>
        <span className="text-[13px] font-medium">{displayName}</span>
        <ChevronDown className={cn('size-3.5 shell-sub transition-transform', open && 'rotate-180')} />
      </>
    ) : (
      <span className="text-[14px] font-semibold">{initial}</span>
    ),
  };

  const body = (
    <div className="px-5 pt-2 max-md:pt-1">
      <div id={label} className="mb-2 text-[13px] leading-5 font-medium">Appearance</div>
      <div role="group" aria-labelledby={label} className={cn(PICKER_TRACK, 'flex items-center')}>
        {(['dark', 'light'] as const).map((m) => {
          const Icon = m === 'dark' ? Moon : Sun;
          const selected = mounted && theme === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={selected}
              onClick={() => setTheme(m)}
              className={cn(
                PICKER_OPTION,
                'inline-flex h-[38px] flex-1 items-center justify-center gap-2 text-[13px] font-medium capitalize',
                selected ? PICKER_ON : cn(PICKER_OFF, 'text-notice-ink'),
              )}
            >
              <Icon className="size-4" />
              {m}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: '/login' })}
        className="-mx-3 mt-2 flex h-12 w-[calc(100%+1.5rem)] items-center gap-3 rounded-full px-3 text-[14px] font-medium transition-colors hover:bg-foreground/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <LogOut className="size-[18px] text-notice-ink" />
        Log out
      </button>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger {...triggerProps} />
        <SheetContent
          side="bottom"
          className="pb-[max(env(safe-area-inset-bottom),0.75rem)]"
        >
          <SheetHeader title="Account" description={email} />
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger {...triggerProps} />
      <PopoverContent
        // Where the notifications open, so the two panels hang from the same place.
        anchor={() => trigger.current?.closest('header') ?? trigger.current}
        align="end"
        alignOffset={28}
        sideOffset={0}
        className={cn(POPOVER_PANEL, 'w-[300px] pt-[18px] pb-2')}
      >
        <div className="px-5 pb-2">
          <PopoverTitle className={cn(POPOVER_TITLE, 'truncate')}>{displayName}</PopoverTitle>
          <PopoverDescription className="truncate text-[12.5px] leading-[18px] text-notice-ink">{email}</PopoverDescription>
        </div>
        {body}
      </PopoverContent>
    </Popover>
  );
}
