'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { LogoMark } from '@/components/shell/LogoMark';
import { SETUP_PARTS, type SetupPart } from '@/lib/owner/setup-parts';
import { cn } from '@/lib/utils';

// Setup is a notebook from 768px and a stack of tiles on phones. Both are this one set of
// elements, and only CSS tells them apart, so turning a tablet loses nothing that was typed.

const PARTS: Record<SetupPart, { name: string; title: string; line: string }> = {
  code: { name: 'Setup code', title: 'Setup code', line: 'Enter the setup code to claim this copy.' },
  you: { name: 'About you', title: 'About you', line: 'Your name, and what to call this copy.' },
  password: { name: 'Password', title: 'Choose a password', line: 'You’ll use it to sign in.' },
  look: { name: 'Look', title: 'Pick a look', line: 'You can switch at any time.' },
};

function Count({ count, className }: { count: number; className: string }) {
  return (
    <div className={className}>
      <p className="text-base leading-6">
        <strong className="tabular mr-1 text-[56px] font-semibold leading-[60px] tracking-[-.05em]">{count}</strong> of 4 done
      </p>
      <div aria-hidden className="mt-3 grid grid-cols-4 gap-1.5">
        {SETUP_PARTS.map((part, i) => (
          <span key={part} className={cn('h-2 rounded-full transition-colors duration-300', i < count ? 'bg-tile-foreground' : 'bg-tile-foreground/26')} />
        ))}
      </div>
    </div>
  );
}

/** The blue page, or the blue tile on phones. */
export function SetupCover({ at, complete, done }: {
  /** The open part, which is also how many are behind you. 4 once the account exists. */
  at: number;
  /** How many parts are filled in right now, for phones, where all of them are open. */
  complete: number;
  done: boolean;
}) {
  return (
    <div className="setup-cover relative flex flex-col rounded-[26px] bg-tile p-[26px] text-tile-foreground md:rounded-[28px_6px_6px_28px] md:px-7 md:pt-9 md:pb-6 desk:px-9 desk:pt-10 desk:pb-7">
      <LogoMark size={40} className="md:hidden" />
      <LogoMark size={48} className="hidden md:block" />
      <h1 id="setup-cover" tabIndex={-1} className="mt-6 text-[30px] font-semibold leading-9 tracking-[-.035em] text-balance outline-none md:mt-[22px] desk:mt-7 desk:text-[36px] desk:leading-[42px]">
        {done && <span className="md:hidden">You’re all set</span>}
        <span className={cn(done && 'hidden md:inline')}>Welcome to Pocketbook</span>
      </h1>
      <Count count={complete} className="mt-3.5 md:hidden" />
      <Count count={at} className="mt-5 hidden md:block" />
      <ol className="mt-auto hidden pt-8 md:block">
        {SETUP_PARTS.map((part, i) => (
          <li key={part} className={cn('flex h-11 items-center justify-between border-t border-tile-foreground/24 text-[15px]', i === at && 'font-semibold')}>
            {PARTS[part].name}
            {i < at && <span className="animate-in fade-in duration-300"><Check aria-hidden className="size-4" strokeWidth={2.4} /><span className="sr-only">Done</span></span>}
          </li>
        ))}
      </ol>
      <span aria-hidden className="setup-bookmark absolute top-[calc(100%-1px)] right-[18px] hidden h-[52px] w-7 bg-tile md:block" />
    </div>
  );
}

/** One part: a tile on phones, the whole right page from 768px when it is the open one. */
export function SetupSection({ part, open, done, children }: {
  part: SetupPart;
  open: boolean;
  done: boolean;
  children: ReactNode;
}) {
  const { title, line } = PARTS[part];
  return (
    <section
      aria-labelledby={`setup-${part}`}
      className={cn('setup-page relative rounded-[26px] bg-card p-5 md:flex-1 md:rounded-none md:bg-transparent md:p-0', !open && 'md:hidden')}
    >
      <SetupTitle id={`setup-${part}`} title={title} line={line} />
      {/* Look needs no tick: one of the two always has the blue edge. */}
      {part !== 'look' && <span className={cn('absolute top-4 right-[18px] grid size-[26px] place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-200 ease-out-quart md:hidden', !done && 'scale-0')}>
        <Check aria-hidden className="size-4" strokeWidth={2.6} />
        {done && <span className="sr-only">Done</span>}
      </span>}
      {children}
    </section>
  );
}

/** The right page's title. Phones show the fields alone, and the title still names the part. */
export function SetupTitle({ id, title, line }: { id: string; title: string; line: string }) {
  return (
    <header className="mb-7 hidden md:block">
      <h2 id={id} tabIndex={-1} className="text-[30px] font-semibold leading-9 tracking-[-.035em] text-balance outline-none">{title}</h2>
      <p className="mt-2 text-[15px] leading-[22px] text-pretty text-muted-foreground">{line}</p>
    </header>
  );
}

/** 1 to 4 on the edge of the page. They go back, never ahead. */
export function SetupTabs({ at, onOpen }: { at: number; onOpen: (at: number) => void }) {
  return (
    <nav aria-label="Parts of setup" className="absolute top-11 left-full hidden gap-2 md:grid">
      {SETUP_PARTS.map((part, i) => (
        <button
          key={part}
          type="button"
          disabled={i > at || at >= SETUP_PARTS.length}
          aria-current={i === at ? 'step' : undefined}
          onClick={() => { if (i !== at) onOpen(i); }}
          className="h-[52px] w-11 rounded-r-[14px] bg-foreground/10 text-[15px] font-semibold outline-hidden transition-colors enabled:hover:bg-foreground/16 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-muted-foreground aria-[current=step]:bg-tile aria-[current=step]:text-tile-foreground"
        >
          {i + 1}<span className="sr-only">, {PARTS[part].name}</span>
        </button>
      ))}
    </nav>
  );
}
