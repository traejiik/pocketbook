'use client';

export type Look = 'dark' | 'light';

// Both themes are on screen at once, so these do not use the page's own colours.
const LOOKS = [
  {
    look: 'dark', name: 'Dark',
    page: 'bg-[hsl(var(--look-dark-page))] text-[hsl(var(--look-dark-ink))]',
    blue: 'bg-[hsl(var(--look-dark-blue))]',
    block: 'bg-[hsl(var(--look-dark-ink)/.14)]',
  },
  {
    look: 'light', name: 'Light',
    page: 'bg-[hsl(var(--look-light-page))] text-[hsl(var(--look-light-ink))]',
    blue: 'bg-[hsl(var(--look-light-blue))]',
    block: 'bg-[hsl(var(--look-light-ink)/.08)]',
  },
] as const;

export function LookPicker({ value, onPick }: { value: Look; onPick: (look: Look) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Look</legend>
      <div className="grid grid-cols-2 gap-3">
        {LOOKS.map(({ look, name, page, blue, block }) => (
          <label
            key={look}
            className={`relative block cursor-pointer rounded-[20px] border-2 border-foreground/20 p-2.5 pb-3 text-center text-sm font-medium has-checked:border-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50 ${page}`}
          >
            <input type="radio" name="look" value={look} checked={value === look} onChange={() => onPick(look)} className="sr-only" />
            <span aria-hidden className="mb-2.5 grid grid-cols-2 gap-1.5">
              <span className={`col-span-2 h-[38px] rounded-[9px] ${blue}`} />
              <span className={`h-[26px] rounded-[8px] ${block}`} />
              <span className={`h-[26px] rounded-[8px] ${block}`} />
            </span>
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
