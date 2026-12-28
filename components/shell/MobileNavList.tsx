'use client';

import type { MouseEvent, ReactNode } from 'react';
import Link from 'next/link';
import { Plus, type LucideIcon } from 'lucide-react';
import { CategoryAvatar } from '@/components/finance/CategoryAvatar';
import { cn } from '@/lib/utils';

export interface HoldItem {
  key: string;
  label: string;
  /** Muted figure at the end of the row: an amount, a date, a count. */
  meta?: string;
  /** What leads the row; a row without one starts something new and gets the plus. */
  lead?: { category: { name: string; color: string } } | { icon: LucideIcon };
  /** Where the row goes, with the nav id to light up on the way. */
  to?: { id: string; href: string };
  /** What the row does here, before going anywhere. */
  run?: () => void;
  current?: boolean;
}

interface MobileNavListProps {
  id: string;
  label: string;
  items: HoldItem[];
  open: boolean;
  /** The tab it grows out of, and whether that tab is folded into the left corner. */
  tab: number;
  folded: boolean;
  /** Already open when `tab` changed: slide across rather than jump. */
  slide: boolean;
  /** Row under a finger that is still down from the hold. */
  hover: number;
  onPick: (item: HoldItem) => void;
}

/**
 * The list a held tab opens: what is recent there, then a way to add one. It
 * stays mounted so it can shrink back into its tab, and is inert while closed.
 * The wrapper spans the bar, so percentages in its origin are the bar's own.
 */
export function MobileNavList({ id, label, items, open, tab, folded, slide, hover, onPick }: MobileNavListProps) {
  return (
    <div
      className="md:hidden pointer-events-none fixed z-40 left-[max(env(safe-area-inset-left),0.875rem)] right-[max(env(safe-area-inset-right),0.875rem)] bottom-[calc(env(safe-area-inset-bottom)+5.125rem)] [view-transition-name:shell-dock-list]"
      style={{
        transformOrigin: `${folded ? '28px' : `calc((100% - 66px) * ${(tab + 0.5) / 5})`} calc(100% + 10px)`,
        opacity: open ? 1 : 0,
        visibility: open ? 'visible' : 'hidden',
        transform: open ? 'none' : 'scale(0.55)',
        filter: open ? 'none' : 'blur(5px)',
        transition: open
          ? 'opacity 140ms ease, transform 380ms var(--ease-spring), filter 200ms ease, visibility 0s'
          : 'opacity 130ms ease, transform 180ms ease, filter 160ms ease, visibility 0s 180ms',
      }}
    >
      <div
        id={id}
        role="group"
        aria-label={label}
        inert={!open}
        className="relative w-[264px] rounded-[26px] border border-border bg-popover p-[7px] text-popover-foreground shadow-pb-3"
        style={{
          left: folded ? 0 : `clamp(0px, calc((100% - 66px) * ${tab / 5} - 56px), calc(100% - 264px))`,
          pointerEvents: open ? 'auto' : 'none',
          transition: open && slide ? 'left 320ms var(--ease-out-quint)' : undefined,
        }}
      >
        {items.map((item, i) => (
          <Row
            key={item.key}
            item={item}
            index={i}
            onPick={onPick}
            className={cn(
              'flex h-[46px] w-full items-center gap-[13px] rounded-[19px] px-3 text-left text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
              hover === i ? 'bg-foreground/[0.09]' : 'active:bg-foreground/[0.09]',
              item.current && 'font-medium',
            )}
            // The rows nearest the thumb land first.
            style={{
              opacity: open ? 1 : 0,
              transform: open ? 'none' : 'translateY(10px)',
              transition: open
                ? `opacity 160ms ease ${(items.length - 1 - i) * 24}ms, transform 320ms var(--ease-out-quint) ${(items.length - 1 - i) * 24}ms, background-color 100ms ease`
                : 'opacity 100ms ease',
            }}
          >
            <Lead item={item} />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.meta && <span className="tabular shrink-0 text-[12.5px] text-muted-foreground">{item.meta}</span>}
          </Row>
        ))}
      </div>
    </div>
  );
}

function Lead({ item }: { item: HoldItem }) {
  if (!item.lead) {
    return (
      <span aria-hidden className="grid size-[26px] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
        <Plus className="size-[15px]" />
      </span>
    );
  }
  if ('category' in item.lead) return <CategoryAvatar {...item.lead.category} size={26} />;
  const Icon = item.lead.icon;
  return (
    <span aria-hidden className={cn('grid size-[26px] shrink-0 place-items-center', !item.current && 'text-muted-foreground')}>
      <Icon className="size-[18px]" />
    </span>
  );
}

/** A link when the row goes somewhere, so it can be opened like one; otherwise a button. */
function Row({ item, index, onPick, children, ...style }: {
  item: HoldItem;
  index: number;
  onPick: (item: HoldItem) => void;
  className: string;
  style: React.CSSProperties;
  children: ReactNode;
}) {
  if (!item.to) {
    return <button type="button" data-hold-item={index} onClick={() => onPick(item)} {...style}>{children}</button>;
  }
  return (
    <Link
      href={item.to.href}
      data-hold-item={index}
      draggable={false}
      aria-current={item.current ? 'page' : undefined}
      onClick={(e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onPick(item);
      }}
      {...style}
    >
      {children}
    </Link>
  );
}
