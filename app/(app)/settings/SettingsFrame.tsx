'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { SectionTransition } from '@/components/shell/SectionTransition';
import { buttonVariants } from '@/components/ui/button';
import { settingsPlace } from '@/lib/settings/place';
import { cn } from '@/lib/utils';

/**
 * The list beside the open page. A phone has room for one of them: the list at
 * `/settings`, the page everywhere else. The address decides, and CSS hides the other.
 */
export function SettingsFrame({ list, children }: { list: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const place = settingsPlace(pathname);
  const atList = place?.section == null;

  return (
    <div className="motion-rise mx-auto grid w-full max-w-[1320px] items-start gap-3 px-5 pb-9 pt-1.5 md:grid-cols-[264px_minmax(0,1fr)] md:px-7 wide:grid-cols-[340px_minmax(0,1fr)]">
      <div className={cn('min-w-0', !atList && 'max-md:hidden')}>{list}</div>
      <SectionTransition>
        <div className={cn('grid min-w-0 gap-2.5 md:gap-3', atList && 'max-md:hidden')}>
          {place?.sub && place.parent && (
            // Phones have both of these in the top bar.
            <div className="max-md:hidden flex items-center gap-3">
              <Link
                href={place.parent.href}
                transitionTypes={['section-back']}
                aria-label={`Back to ${place.parent.label}`}
                className={buttonVariants({ variant: 'surface', size: 'icon' })}
              >
                <ChevronLeft className="size-5" />
              </Link>
              <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.04em]">{place.title}</h2>
            </div>
          )}
          {children}
        </div>
      </SectionTransition>
    </div>
  );
}
