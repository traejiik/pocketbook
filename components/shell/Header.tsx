'use client';

import { useRouter, usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { useState, useEffect, useRef, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { NotificationsBell } from '@/components/shell/NotificationsBell';
import { ProfileMenu } from '@/components/shell/ProfileMenu';
import { titleForPath, navIdForPath } from '@/components/shell/nav';
import { ExportTransactionsButton } from '@/components/transactions/ExportTransactionsDialog';

interface HeaderProps {
  displayName?: string;
  className?: string;
}

// Desktop / tablet header (md+): fixed title slot, search (desktop only), right cluster.
// Its colours come from the page's top, when it has one (`PageTop`).
export function Header({ displayName = 'User', className }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchValue, setSearchValue] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const title = titleForPath(pathname);
  const isTransactions = navIdForPath(pathname) === 'transactions';

  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      // The field shows on desktop only; elsewhere the browser keeps its own shortcut.
      if ((e.metaKey || e.ctrlKey) && e.key === 'k' && searchRef.current?.offsetParent) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  function handleSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && searchValue.trim()) {
      router.push(`/transactions?q=${encodeURIComponent(searchValue.trim())}`);
      setSearchValue('');
      searchRef.current?.blur();
    }
    if (e.key === 'Escape') {
      setSearchValue('');
      searchRef.current?.blur();
    }
  }

  return (
    <header className={cn('h-[68px] shrink-0 items-center gap-4 pl-7 pr-6 relative z-30 shell-bar [view-transition-name:shell-header]', className)}>
      {/* Fixed-width title slot — keeps search aligned across screens */}
      <div className="w-[148px] shrink-0">
        <h1 className="text-[17px] font-semibold tracking-tight whitespace-nowrap truncate">
          {title}
        </h1>
      </div>

      {/* Search */}
      <div className="flex-1 max-w-[400px]">
        <label className="hidden min-[1025px]:flex items-center gap-2.5 h-9 px-3.5 rounded-[10px] border shell-field shell-sub focus-within:ring-2 focus-within:ring-current cursor-text">
          <Search className="w-[15px] h-[15px]" />
          <input
            ref={searchRef}
            className="flex-1 bg-transparent outline-none text-[12.5px] text-[var(--top-ink,hsl(var(--foreground)))] placeholder:text-[var(--top-sub,hsl(var(--muted-foreground)))] min-w-0"
            placeholder="Search this month’s transactions…"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onKeyDown={handleSearchKey}
          />
          <span className="mono text-[10px]">⌘K</span>
        </label>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {isTransactions && (
          <ExportTransactionsButton className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 h-9 px-4 rounded-[10px] text-[12.5px] font-medium text-muted-foreground hover:text-foreground bg-card border border-border/50 hover:border-border transition-colors" />
        )}
        <NotificationsBell />
        <ProfileMenu displayName={displayName} />
      </div>
    </header>
  );
}
