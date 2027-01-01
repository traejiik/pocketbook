import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import nextConfig from '@/next.config.mjs';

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

  it('keeps visited pages, and pages loaded ahead, for 30 seconds', () => {
    expect(nextConfig.experimental?.staleTimes).toEqual({ dynamic: 30, static: 30 });
  });

  it('starts loading a tab on finger-down, before the choice is made on letting go', () => {
    const nav = source('components/shell/MobileNav.tsx');
    const down = nav.slice(nav.indexOf('function onPointerDown'), nav.indexOf('function onPointerMove'));
    expect(down).toContain('warm(tab)');
    expect(nav).toContain('PrefetchKind.FULL');
  });

  it('forgets them when an insight is saved, since a stream cannot revalidate', () => {
    const card = source('components/insights/InsightCard.tsx');
    const saved = card.slice(card.indexOf('if (data.done && data.saved)'), card.indexOf('es.onerror'));
    expect(saved).toContain('router.refresh()');
  });
});

describe('the dashboard', () => {
  it('waits for no Ollama ping, which takes three seconds when the host is off', () => {
    const page = source('app/(app)/dashboard/page.tsx');
    expect(page).not.toMatch(/ollama/i);
  });
});

describe('browser bundle', () => {
  it('imports zod as a namespace, since `{ z }` also ships every language of its messages', () => {
    const files = ['app', 'components', 'lib', 'server-actions'].flatMap((dir) =>
      readdirSync(path.join(process.cwd(), dir), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => path.join(dir, file)),
    );
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => /import \{[^}]*\bz\b[^}]*\} from ['"]zod['"]/.test(source(file)))).toEqual([]);
  });
});
