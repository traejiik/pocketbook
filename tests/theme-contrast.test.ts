import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, test } from 'vitest';

type Theme = 'light' | 'dark';
type Rgba = [number, number, number, number];

const globals = readFileSync('app/globals.css', 'utf8');

/** Every `--name: value` in the block that opens with this selector. */
function block(selector: string): Record<string, string> {
  const start = globals.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = globals.slice(start, globals.indexOf('\n}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

/** The values `<html class="… shell-twotone">` ends up with, as in app/layout.tsx. */
const THEMES: Record<Theme, Record<string, string>> = {
  light: { ...block(':root'), ...block('.shell-twotone') },
  dark: { ...block(':root'), ...block('.shell-twotone'), ...block('.dark'), ...block('.dark.shell-twotone') },
};

// `.calm-inset` is a class and not a token, so its share of the text colour is read from its rule.
const inset = globals.match(/\.calm-inset \{\s*background: hsl\(var\(--foreground\) \/ 0\.(\d\d)\)/);
for (const theme of Object.values(THEMES)) {
  theme.inset = `color-mix(in srgb, hsl(var(--foreground)) ${Number(inset![1])}%, transparent)`;
}

// So are the shares in the quiet button on a blue tile.
const quiet = readFileSync('components/ui/button.tsx', 'utf8').match(/"bg-tile-foreground\/(\d+) text-tile-foreground [^"]* dark:bg-background\/(\d+) /);
THEMES.light['tile-quiet'] = `color-mix(in srgb, hsl(var(--tile-foreground)) ${Number(quiet![1])}%, transparent)`;
THEMES.dark['tile-quiet'] = `color-mix(in srgb, hsl(var(--background)) ${Number(quiet![2])}%, transparent)`;

// And the share of blue in the likely answer on a grey card.
const tint = readFileSync('components/ui/button.tsx', 'utf8').match(/"bg-primary\/(\d+) text-foreground hover:bg-primary\/(\d+)"/);
for (const theme of Object.values(THEMES)) {
  theme.tint = `color-mix(in srgb, hsl(var(--primary)) ${Number(tint![1])}%, transparent)`;
  theme['tint-hover'] = `color-mix(in srgb, hsl(var(--primary)) ${Number(tint![2])}%, transparent)`;
}

function hsl(triplet: string): Rgba {
  const [h, s, l] = triplet.split(/\s+/).map(parseFloat);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4), 1];
}

function resolve(theme: Theme, value: string): Rgba {
  if (value === 'transparent') return [0, 0, 0, 0];
  if (value === 'black') return [0, 0, 0, 1];
  const whole = value.match(/^var\(--([\w-]+)\)$/);
  if (whole) return color(theme, whole[1]);
  const reference = value.match(/^hsl\(var\(--([\w-]+)\)\)$/);
  if (reference) return color(theme, reference[1]);
  const mix = value.match(/^color-mix\(in srgb, (.+?) (\d+)%, (.+)\)$/);
  if (mix) {
    const [first, second] = [resolve(theme, mix[1]), resolve(theme, mix[3])];
    const share = Number(mix[2]) / 100;
    const alpha = first[3] * share + second[3] * (1 - share);
    const channel = (i: number) => (first[i] * first[3] * share + second[i] * second[3] * (1 - share)) / alpha;
    return [channel(0), channel(1), channel(2), alpha];
  }
  return hsl(value);
}

function color(theme: Theme, token: string): Rgba {
  const value = THEMES[theme][token];
  if (!value) throw new Error(`no --${token} in ${theme}`);
  return resolve(theme, value);
}

function luminance([r, g, b]: Rgba) {
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast of a text colour on the layers under it, painted bottom first. */
function contrast(theme: Theme, text: string, ...layers: string[]) {
  const surface = layers
    .map((layer) => color(theme, layer))
    .reduce((under, over) => under.map((v, i) => (i === 3 ? 1 : over[i] * over[3] + v * (1 - over[3]))) as Rgba);
  const [dark, light] = [luminance(color(theme, text)), luminance(surface)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

function components(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx'))
    .map((file) => path.join(folder, file));
}

test('the sums match known contrasts', () => {
  expect(contrast('light', 'primary-foreground', 'primary')).toBeCloseTo(5.69, 1);
  expect(contrast('light', 'muted-foreground', 'background')).toBeCloseTo(5.51, 1);
});

describe.each(['light', 'dark'] as const)('%s', (theme) => {
  it.each([
    ['expense', 'card'],
    ['expense', 'background'],
    ['warning-ink', 'card'],
    ['warning-ink', 'background'],
    ['destructive-foreground', 'destructive-solid'],
    ['tile-foreground', 'tile'],
    ['tile-foreground', 'tile-fold'],
    ['destructive', 'background'],
    ['muted-foreground', 'background'],
    ['foreground', 'note-good'],
  ])('%s reads on %s', (text, surface) => {
    expect(contrast(theme, text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['foreground', 'muted-foreground', 'income', 'expense', 'savings', 'warning-ink', 'destructive'])(
    '%s reads on a grey list inside a sheet',
    (text) => {
      expect(contrast(theme, text, 'card', 'inset')).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('both buttons read on a blue tile', () => {
    expect(contrast(theme, 'tile-foreground', 'tile', 'tile-quiet')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'tile', 'tile-foreground')).toBeGreaterThanOrEqual(4.5);
  });

  it('a tinted button reads on a card and on a grey list', () => {
    for (const layer of ['tint', 'tint-hover']) {
      expect(contrast(theme, 'foreground', 'card', layer), layer).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme, 'foreground', 'card', 'inset', layer), layer).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('text reads on the raised panel, and on a picker in it', () => {
    for (const text of ['foreground', 'muted-foreground', 'destructive']) {
      expect(contrast(theme, text, 'raised'), text).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(theme, 'muted-foreground', 'raised-track')).toBeGreaterThanOrEqual(4.5);
  });

  it('text reads on a question, and on its safe answer', () => {
    expect(contrast(theme, 'foreground', 'question')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'question-ink', 'question')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'foreground', 'question', 'question-button')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'foreground', 'question-plain')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'question-ink', 'question-plain')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'foreground', 'question-plain', 'question-button')).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['green', 'orange', 'blue'])('text reads on the %s top, and on its buttons', (tone) => {
    for (const text of ['ink', 'sub']) {
      for (const end of ['a', 'b']) {
        const on = (...layers: string[]) =>
          contrast(theme, `top-${tone}-${text}`, `top-${tone}-${end}`, ...layers.map((l) => `top-${tone}-${l}`));
        expect(on(), `${text} on ${end}`).toBeGreaterThanOrEqual(4.5);
        expect(on('field'), `${text} on a button on ${end}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // Only ever a large + or −, so 3:1 is the bar.
  it.each(['top-blue-pos', 'top-blue-neg'])('%s reads on the blue top', (sign) => {
    expect(contrast(theme, sign, 'top-blue-a')).toBeGreaterThanOrEqual(3);
    expect(contrast(theme, sign, 'top-blue-b')).toBeGreaterThanOrEqual(3);
  });

  it('the count badge reads on a card and on the page', () => {
    expect(contrast(theme, 'warning-ink', 'card', 'count')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, 'warning-ink', 'background', 'count')).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['foreground', 'notice-ink', 'expense', 'income', 'savings'])('%s reads on a notification', (text) => {
    expect(contrast(theme, text, 'notice')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme, text, 'notice-hover'), 'pointed at').toBeGreaterThanOrEqual(4.5);
  });

  it('says Connected in a green that reads on a card', () => {
    expect(contrast(theme, 'success', 'card')).toBeGreaterThanOrEqual(4.5);
  });

  it('a question on a toast reads on its quiet answer', () => {
    expect(contrast(theme, 'foreground', 'notice', 'question-button')).toBeGreaterThanOrEqual(4.5);
  });

  it('the current page reads on its pill', () => {
    expect(contrast(theme, 'foreground', 'background', 'nav-current')).toBeGreaterThanOrEqual(4.5);
    // The countdown under Recurring, on and off that page.
    expect(contrast(theme, 'warning-ink', 'background', 'nav-current')).toBeGreaterThanOrEqual(4.5);
  });
});

// Setup shows both themes side by side, so each keeps a copy of its colours.
it.each(['light', 'dark'] as const)('the %s look in setup matches its theme', (look) => {
  for (const [copy, token] of [['page', 'background'], ['blue', 'primary'], ['ink', 'foreground']]) {
    expect(color('light', `look-${look}-${copy}`), copy).toEqual(color(look, token));
  }
  expect(contrast('light', `look-${look}-ink`, `look-${look}-page`)).toBeGreaterThanOrEqual(4.5);
});

test('red text reads in light mode', () => {
  expect(contrast('light', 'destructive', 'card')).toBeGreaterThanOrEqual(4.5);
  expect(contrast('light', 'destructive', 'background')).toBeGreaterThanOrEqual(4.5);
});

test('amber is never used as text, because it cannot be read on white', () => {
  const found = [...components('app'), ...components('components')].filter((file) =>
    /\btext-warning(?!-)/.test(readFileSync(file, 'utf8')),
  );
  expect(found).toEqual([]);
});
