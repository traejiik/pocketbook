'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { usePageMove } from '@/components/providers/page-move-context';
import { ModelTag } from '@/components/insights/ModelTag';
import { navIdForPath, titleForPath } from '@/components/shell/nav';
import { NotificationsBell } from '@/components/shell/NotificationsBell';
import { ProfileMenu } from '@/components/shell/ProfileMenu';
import { settingsPlace } from '@/lib/settings/place';

// Mobile top bar (<md): large title, sticky and solid, with a hairline, or in the
// colour of the page's top while that is under it. A page inside Settings has a back
// button and its own name here, and no bell or account.
export function MobileTopBar({ displayName, model }: { displayName?: string; model: string }) {
  const { at } = usePageMove();
  const place = settingsPlace(at);
  const back = place?.parent;

  return (
    <header className="md:hidden sticky top-0 z-30 [view-transition-name:shell-top-bar] flex items-center justify-between gap-3 shell-bar-phone px-(--shell-side,1rem) pb-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
      <div className="flex min-h-11 min-w-0 items-center gap-1">
        {back && (
          <Link
            href={back.href}
            transitionTypes={['section-back']}
            aria-label={`Back to ${back.label}`}
            className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            <ChevronLeft className="size-6" />
          </Link>
        )}
        <h1 className="text-[21px] font-semibold tracking-tight leading-tight shrink-0 max-w-full truncate">
          {place?.title ?? titleForPath(at)}
        </h1>
        {navIdForPath(at) === 'insights' && <ModelTag model={model} className="ml-2 shrink" />}
      </div>
      {!back && (
        <div className="flex shrink-0 items-center gap-1.5">
          <NotificationsBell />
          <ProfileMenu displayName={displayName} showName={false} />
        </div>
      )}
    </header>
  );
}
