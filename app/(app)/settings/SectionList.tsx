'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { When } from '@/components/ui/when';
import { SETTINGS_SECTIONS, type SettingsSectionId } from '@/components/shell/nav';
import { settingsPlace } from '@/lib/settings/place';
import type { SummaryLine } from '@/lib/settings/summary';
import { cn } from '@/lib/utils';

interface SectionListProps {
  name: string;
  initial: string;
  /** Under the name: the instance and its version. */
  about: string;
  lines: Record<Exclude<SettingsSectionId, 'profile'>, SummaryLine>;
}

/** The blue profile card, then a row for each other section. */
export function SectionList({ name, initial, about, lines }: SectionListProps) {
  const pathname = usePathname();
  // From 768px `/settings` has Money open beside the list, so Money is the current row there.
  const open = settingsPlace(pathname)?.section ?? 'money';

  return (
    <nav aria-label="Settings sections" className="grid gap-2.5 md:gap-3">
      <Link
        href="/settings/profile"
        transitionTypes={['section-open']}
        aria-current={open === 'profile' ? 'page' : undefined}
        className="flex items-center gap-4 rounded-[26px] bg-tile px-6 py-[22px] text-tile-foreground outline-2 outline-offset-3 outline-transparent transition-[outline-color] focus-visible:outline-ring md:gap-3 md:p-[18px] md:aria-[current]:outline-foreground wide:gap-4 wide:px-6 wide:py-[22px]"
      >
        <span
          aria-hidden="true"
          className="flex size-16 shrink-0 items-center justify-center rounded-full bg-tile-foreground/16 text-[28px] font-semibold leading-none md:size-[52px] md:text-[23px] wide:size-16 wide:text-[28px]"
        >
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[22px] font-semibold leading-7 tracking-[-0.04em]">{name}</span>
          <span className="tabular block text-[13px] leading-[18px] [overflow-wrap:anywhere]">{about}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 md:hidden" />
      </Link>

      <ul className="calm-card p-2">
        {SETTINGS_SECTIONS.map(({ id, label, icon: Icon }) => {
          if (id === 'profile') return null;
          const line = lines[id];
          return (
            <li key={id}>
              <Link
                href={`/settings/${id}`}
                transitionTypes={['section-open']}
                aria-current={open === id ? 'page' : undefined}
                className={cn(
                  'flex min-h-[68px] items-center gap-3.5 rounded-[20px] px-3.5 py-2 transition-colors hover:bg-foreground/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60',
                  open === id && 'md:bg-foreground/10',
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-medium leading-5">{label}</span>
                  <span className="tabular block text-[13px] leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">
                    {line.text}{line.at && <> <When iso={line.at} show={line.time ? 'both' : 'day'} /></>}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground md:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
