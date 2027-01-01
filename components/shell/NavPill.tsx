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

/** A row's name, with what is coming up under it. Both lines fit in the row's 44px. */
export function NavLabel({ label, note }: { label: string; note?: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={note ? 'block leading-[18px]' : undefined}>{label}</span>
      {note && <span className="tabular block truncate text-[11.5px] leading-[14px] text-warning-ink">{note}</span>}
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
