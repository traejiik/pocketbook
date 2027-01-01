import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
