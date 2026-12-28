import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToReadableStream } from 'react-dom/server.edge';
import { createElement, Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import nextConfig from '@/next.config.mjs';
import { AiCardStatus, AiCardStatusSkeleton } from '@/components/dashboard/AiCardStatus';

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

describe('AI card on the dashboard', () => {
  // Inside an element, as on the page: React holds back a root-level boundary.
  const card = (reachable: Promise<boolean>, insightCount = 0) =>
    createElement(
      'section',
      null,
      createElement(
        Suspense,
        { fallback: createElement(AiCardStatusSkeleton) },
        // An async server component: valid at runtime, not in the createElement types.
        createElement(AiCardStatus as unknown as React.FC<Parameters<typeof AiCardStatus>[0]>, {
          reachable,
          insightCount,
          lastInsightDate: '05 Dec',
        }),
      ),
    );

  it('sends the page before Ollama has answered', async () => {
    let answer = (_: boolean) => {};
    const stream = await renderToReadableStream(card(new Promise<boolean>((resolve) => { answer = resolve; })));
    const reader = stream.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain('data-slot="skeleton"');
    expect(first).not.toContain('Ollama');

    answer(false);
    let rest = '';
    for (let part = await reader.read(); !part.done; part = await reader.read()) rest += new TextDecoder().decode(part.value);
    expect(rest).toContain('Configure Ollama');
  });

  it('offers to generate when Ollama answers', async () => {
    const stream = await renderToReadableStream(card(Promise.resolve(true), 2));
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain('2 insights generated so far · last on 05 Dec');
    expect(html).toContain('href="/insights"');
  });

  it('is the only part of the page that waits for the ping', () => {
    const page = source('app/(app)/dashboard/page.tsx');
    const reads = page.slice(page.indexOf('await Promise.all(['), page.indexOf('const anchor ='));
    expect(reads).not.toContain('pingPromise');
    expect(page).toContain('reachable={pingPromise}');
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
