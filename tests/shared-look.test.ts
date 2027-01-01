import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';

const source = (file: string) => readFileSync(file, 'utf8');
const globals = source('app/globals.css');

/** The body of one class in `globals.css`. */
const rule = (name: string) => globals.match(new RegExp(`\\n  \\.${name} \\{([^}]*)\\}`))?.[1] ?? '';

describe('cards', () => {
  it('have 26px corners and no border', () => {
    expect(rule('calm-card')).toContain('border-radius: 26px');
    expect(rule('calm-card')).not.toContain('border:');
  });

  it('a list inside a sheet does not use the sheet’s own colour', () => {
    expect(rule('calm-inset')).toContain('background: hsl(var(--foreground) / 0.06)');
    for (const file of ['TransactionImportReview', 'RecurringImportReview', 'CategoryResolver']) {
      expect(source(`components/import/${file}.tsx`), file).not.toContain('calm-card');
    }
  });
});

describe('the button', () => {
  it('has two sizes, one that steps down on desktop, and a circle', () => {
    expect(buttonVariants()).toMatch(/\brounded-full\b/);
    expect(buttonVariants()).toContain('h-11');
    expect(buttonVariants({ size: 'lg' })).toContain('h-[52px]');
    expect(buttonVariants({ size: 'sheet' })).toContain('h-[52px]');
    expect(buttonVariants({ size: 'sheet' })).toContain('xl:h-11');
    expect(buttonVariants({ size: 'icon' })).toContain('size-11');
  });

  it('is solid red to delete, and card coloured on the page itself', () => {
    expect(buttonVariants({ variant: 'destructive' })).toContain('bg-destructive-solid');
    // `secondary` is 1.03:1 on the light page: a grey button there would be loose text.
    expect(buttonVariants({ variant: 'surface' })).toContain('bg-card');
    expect(source('components/savings/SavingsView.tsx')).toContain('<Button variant="surface"');
    expect(source('components/insights/InsightCard.tsx')).not.toContain('variant="secondary"');
  });
});
