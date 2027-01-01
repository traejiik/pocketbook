'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { NAV_ROW, NAV_ROW_OFF, NAV_ROW_ON } from '@/components/shell/NavPill';
import { hrefFor, siblingTransitionTypes, type NavItem } from '@/components/shell/nav';

interface NavTreeItemProps {
  item: NavItem;
  /** The parent section is the current route (`/settings/*`). */
  active: boolean;
  /** Current child id, from `subNavIdForPath`. */
  activeChildId: string | null;
  /** Left padding of the parent row, so its icon lines up with the host's rows. */
  rowClassName: string;
  /** Left margin of the list, which puts its line under the parent icon's centre. */
  listClassName: string;
}

/**
 * A nav row with subpages (sidebar and open tablet drawer). The row links to
 * the first child; the chevron only toggles the list. The list opens whenever
 * the section is entered and folds away when you leave it, so the tree never
 * crowds the rest of the nav. The host's pill marks the parent, so the open
 * section is told apart by its text alone. Connector lines are borders, not SVG.
 */
export function NavTreeItem({ item, active, activeChildId, rowClassName, listClassName }: NavTreeItemProps) {
  const [open, setOpen] = useState(active);
  // Follow the route in and out of the section, still letting the chevron
  // override it in between. Adjusted during render rather than in an effect.
  const [prevActive, setPrevActive] = useState(active);
  if (active !== prevActive) {
    setPrevActive(active);
    setOpen(active);
  }

  const Icon = item.icon;
  const children = item.children ?? [];

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="relative">
        <Link
          href={hrefFor(item)}
          aria-current={active && !activeChildId ? 'page' : undefined}
          className={cn(NAV_ROW, 'gap-3 pr-11', rowClassName, active ? NAV_ROW_ON : NAV_ROW_OFF)}
        >
          <Icon className={cn('size-[18px] shrink-0', active && 'text-primary')} />
          <span className="flex-1">{item.label}</span>
        </Link>
        <CollapsibleTrigger
          aria-label={`${open ? 'Hide' : 'Show'} ${item.label} sections`}
          className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60"
        >
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 transition-transform duration-200 ease-(--ease-out-quart)',
              open && 'rotate-180',
            )}
          />
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent>
        <ul className={cn('pt-0.5 pb-1', listClassName)}>
          {children.map((child, i) => {
            const childActive = active && activeChildId === child.id;
            const last = i === children.length - 1;
            return (
              <li
                key={child.id}
                className={cn(
                  'relative pl-4 py-px',
                  // Elbow: trunk down to the row's middle, curving into the row.
                  'before:absolute before:left-0 before:top-0 before:h-1/2 before:w-2.5 before:border-l before:border-b before:border-border before:rounded-bl-[8px]',
                  // Trunk continues past every row but the last.
                  !last && 'after:absolute after:left-0 after:top-0 after:bottom-0 after:border-l after:border-border',
                )}
              >
                <Link
                  href={`/${item.id}/${child.id}`}
                  transitionTypes={active ? siblingTransitionTypes(children, activeChildId, child.id) : undefined}
                  aria-current={childActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center px-2.5 py-[7px] rounded-full text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                    childActive
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground hover:bg-foreground/6 hover:text-foreground',
                  )}
                >
                  {child.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
