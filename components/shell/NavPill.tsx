/** A row of the sidebar, the rail or its drawer. 44px tall and 4px apart, which `NavPill` counts on. */
export const NAV_ROW =
  'relative flex h-11 items-center rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60';
export const NAV_ROW_ON = 'text-foreground';
export const NAV_ROW_OFF = 'text-muted-foreground hover:bg-foreground/6 hover:text-foreground';

const STEP = 48;

/** The current page's fill. It slides behind the rows, and renders nothing at -1. */
export function NavPill({ index }: { index: number }) {
  if (index < 0) return null;
  return (
    <span
      aria-hidden
      className="absolute inset-x-0 top-0 h-11 rounded-full bg-nav-current shadow-pb-1 transition-transform duration-[280ms] ease-[cubic-bezier(.32,.72,0,1)] dark:shadow-none"
      style={{ transform: `translateY(${index * STEP}px)` }}
    />
  );
}

/** How many renewals are due soon, at the end of the Renewals row. */
export function RenewalsBadge({ count }: { count: number }) {
  return (
    <span className="renewal-badge inline-flex h-[22px] min-w-6 shrink-0 items-center justify-center rounded-full px-[7px] text-[12px] leading-none font-medium tabular">
      {count}
    </span>
  );
}

/** The N shortcut, inside the Add transaction button. */
export function AddHint() {
  return (
    <span aria-hidden className="mono rounded-[5px] border border-current px-[5px] text-[10.5px] leading-[15px] font-normal opacity-85">
      N
    </span>
  );
}
