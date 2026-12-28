import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8');

describe('switching pages', () => {
  it('runs no view transition between top-level pages, because one swallows taps while it plays', () => {
    const shell = source('components/shell/AppShell.tsx');
    expect(shell).not.toMatch(/ViewTransition|PageTransition/);
    expect(source('app/(app)/layout.tsx')).not.toContain('ViewTransition');
  });

  it('never plays a leaving page backwards, which holds it opaque until the end', () => {
    const globals = source('app/globals.css');
    const leaving = [...globals.matchAll(/::view-transition-old\([^{]*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(leaving.length).toBeGreaterThan(0);
    for (const rule of leaving) expect(rule).not.toContain('reverse');
  });
});
