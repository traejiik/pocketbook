import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavPill } from '@/components/shell/NavPill';
import { NAV, SETTINGS_SECTIONS, navIndexForPath, titleForPath } from '@/components/shell/nav';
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

describe('a button on a grey list', () => {
  it('is card coloured, because grey on grey reads as loose text', () => {
    const resolver = source('components/import/CategoryResolver.tsx');
    expect(resolver).not.toContain('variant="secondary"');
    expect(resolver.match(/variant="surface"/g)).toHaveLength(2);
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

const FORMS = [
  'components/transactions/TransactionForm.tsx',
  'components/recurring/RecurringForm.tsx',
  'components/categories/CategoryForm.tsx',
];

/** The opening tag of every `<Button>` in a file, braces and all. */
function buttonTags(file: string): string[] {
  const text = source(file);
  return [...text.matchAll(/<Button(?=[\s/>])/g)].map(({ index }) => {
    let depth = 0;
    let end = index;
    for (; text[end] !== '>' || depth > 0; end++) {
      if (text[end] === '{') depth++;
      if (text[end] === '}') depth--;
    }
    return text.slice(index, end + 1);
  });
}

describe('places that use the button', () => {
  it.each(FORMS)('%s: the footer is a 44px bin and one main button that can shrink', (file) => {
    const save = buttonTags(file).filter((tag) => tag.includes('type="submit"'));
    expect(save).toHaveLength(1);
    expect(save[0]).toContain('size="sheet"');
    expect(save[0]).toContain('className="min-w-0 flex-1 shrink"');
    expect(source(file)).toContain('<span className="truncate">');
    const bins = buttonTags(file).filter((tag) => /aria-label="(?:Delete|Archive) this/.test(tag));
    expect(bins.length).toBeGreaterThan(0);
    for (const bin of bins) expect(bin).toContain('size="icon"');
  });

  it('set neither a height nor corners', () => {
    const files = ['app', 'components'].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.tsx'))
        .map((file) => path.join(folder, file)),
    );
    const own = files
      .filter((file) => file !== path.join('components', 'ui', 'calendar.tsx'))
      .flatMap((file) => buttonTags(file).map((tag) => ({ file, tag })))
      .filter(({ tag }) => /className=(?:"|\{cn\()[^}]*?[\s"':!](?:h|size|rounded)-/.test(tag));
    expect(own).toEqual([]);
  });
});

const PICKERS = [
  'components/ui/segmented.tsx',
  'components/ui/stepper.tsx',
  'components/finance/KindStrip.tsx',
  'components/shell/ProfileMenu.tsx',
  'components/transactions/TransactionForm.tsx',
  'components/recurring/RecurringForm.tsx',
];

describe('pickers', () => {
  it.each(PICKERS)('%s uses the one picker style', (file) => {
    expect(source(file)).toMatch(/from ['"]@\/components\/ui\/picker['"]/);
    expect(source(file)).not.toMatch(/bg-secondary(?:\/80)?[^'"]*p-\[3px\]|p-\[3px\][^'"]*bg-secondary/);
  });

  it('the sliding mark is as round as its options', () => {
    expect(source('components/ui/segmented.tsx')).not.toMatch(/rounded-\[(8|9|10|12)px\]/);
  });
});

const SHEETS = [
  ...FORMS,
  'components/import/ImportReviewSheet.tsx',
  'components/shell/NotificationsBell.tsx',
  'components/shell/ProfileMenu.tsx',
];

describe('sheets', () => {
  const sheet = source('components/ui/sheet.tsx');

  it('the shared sheet owns the frame', () => {
    for (const part of ['max-w-[560px]', 'max-h-[86dvh]', 'rounded-t-[28px]', 'w-[420px]', 'rounded-l-[28px]']) {
      expect(sheet).toContain(part);
    }
    expect(sheet).not.toContain('border-border');
  });

  it.each(SHEETS)('%s has no frame of its own', (file) => {
    expect(source(file)).toContain('<SheetHeader title=');
    expect(source(file)).not.toMatch(/rounded-t-\[24px\]|max-w-\[402px\]|92dvh|<SheetTitle|<SheetClose/);
  });

  it('the title row and the footer never scroll away', () => {
    expect(sheet.slice(sheet.indexOf('function SheetHeader'))).toContain('shrink-0');
    for (const file of FORMS) {
      expect(source(file)).toMatch(/min-h-0 flex-1 [^"]*overflow-y-auto/);
      expect(source(file)).toMatch(/Footer: stays put[^\n]*\n\s*<SheetQuestion guard=\{guard\}[\s\S]{0,700}?<div className="flex shrink-0/);
    }
  });
});

describe('sidebar', () => {
  it('finds the current row, Settings sections included', () => {
    expect(navIndexForPath('/dashboard')).toBe(0);
    expect(navIndexForPath('/settings/data')).toBe(NAV.length - 1);
    expect(navIndexForPath('/nowhere')).toBe(-1);
  });

  it('the pill follows the row, and is absent off the menu', () => {
    expect(renderToStaticMarkup(createElement(NavPill, { index: 2 }))).toContain('translateY(96px)');
    expect(renderToStaticMarkup(createElement(NavPill, { index: -1 }))).toBe('');
  });

  it('Settings stays last, so its open list never moves another row', () => {
    expect(NAV.findIndex((n) => n.children)).toBe(NAV.length - 1);
  });

  it('the drawer’s shade counts as part of it, so closing from there hands the focus back', () => {
    expect(source('components/shell/TabletRail.tsx')).toMatch(/aria-label="Close navigation"\s+data-rail-panel/);
  });

  it('is called Insights', () => {
    expect(titleForPath('/insights')).toBe('Insights');
    expect(SETTINGS_SECTIONS.find((s) => s.id === 'ai-insights')!.label).toBe('Insights');
  });

  it.each(['Sidebar', 'TabletRail'])('%s sits on the page, with no divider', (file) => {
    expect(source(`components/shell/${file}.tsx`)).not.toMatch(/bg-card|border-r\b/);
  });

  it.each(['Sidebar', 'TabletRail'])('%s scrolls its menu in a short window, never Add', (file) => {
    expect(source(`components/shell/${file}.tsx`)).toMatch(/<nav className="[^"]*min-h-0 flex-1 overflow-y-auto/);
  });
});

describe('room for the bigger buttons', () => {
  it('a dialog title and description stop before the X', () => {
    expect(source('components/ui/dialog.tsx')).toContain('[&:has([data-slot=dialog-close])_[data-slot=dialog-header]]:pr-10');
  });

  it('the Insights buttons wrap on a phone instead of being cut off', () => {
    const card = source('components/insights/InsightCard.tsx');
    expect(card).toContain('flex flex-wrap items-center gap-2 sm:shrink-0');
    expect(card).toContain('border-t border-border flex flex-wrap items-center justify-between');
  });
});
