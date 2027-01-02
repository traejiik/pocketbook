import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { NAV, SETTINGS_SECTIONS, navIdForPath, titleForPath } from '@/components/shell/nav';
import { settingsPlace } from '@/lib/settings/place';
import nextConfig from '@/next.config.mjs';

const source = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8');

describe('settings sections', () => {
  test('every section has a route', () => {
    expect(SETTINGS_SECTIONS.map((s) => s.label)).toEqual(['Profile', 'Wallet', 'Insights', 'Notifications', 'Devices', 'Data']);
    for (const section of SETTINGS_SECTIONS) {
      const page = path.join(process.cwd(), 'app/(app)/settings', section.id, 'page.tsx');
      expect(existsSync(page), section.id).toBe(true);
    }
  });

  test.each([
    ['/settings', null, 'Settings', null, false],
    ['/settings/money', 'money', 'Wallet', '/settings', false],
    ['/settings/money/rates/EUR', 'money', 'EUR', '/settings/money', true],
    ['/settings/money/main-currency', 'money', 'Main currency', '/settings/money', true],
    ['/settings/money/subscriptions', 'money', 'Subscriptions', '/settings/money', true],
    ['/settings/devices/clx123', 'devices', 'Device', '/settings/devices', true],
    ['/settings/devices/connect', 'devices', 'Connect a device', '/settings/devices', true],
    ['/settings/data/auto-file-rules', 'data', 'Auto-file rules', '/settings/data', true],
  ])('%s knows its title and where back leads', (address, section, title, back, sub) => {
    const place = settingsPlace(address)!;
    expect([place.section, place.title, place.parent?.href ?? null, place.sub]).toEqual([section, title, back, sub]);
  });

  test('other pages have no place in Settings', () => {
    expect(settingsPlace('/savings')).toBeNull();
    expect(settingsPlace('/settingsx')).toBeNull();
  });

  test('the old addresses still lead somewhere', async () => {
    expect(await nextConfig.redirects!()).toEqual([
      { source: '/settings/general', destination: '/settings/money', permanent: true },
      { source: '/settings/ai-insights', destination: '/settings/insights', permanent: true },
      { source: '/settings/security', destination: '/settings/devices', permanent: true },
      { source: '/renewals', destination: '/recurring', permanent: true },
    ]);
  });

  test('no menu lists the sections', () => {
    for (const file of ['Sidebar', 'TabletRail', 'MobileNav']) {
      expect(source(`components/shell/${file}.tsx`)).not.toMatch(/NavTree|SETTINGS_SECTIONS|item\.children/);
    }
    expect(existsSync('components/shell/NavTree.tsx')).toBe(false);
  });

  // The list is in the layout, which is not read again when you move between pages.
  test.each(['setFxAutoSync', 'setInsightsPerMonth', 'setOllamaModel', 'forceFxSync'])('%s refreshes the list', (name) => {
    const body = source('server-actions/settings.ts').split(`export async function ${name}(`)[1].split('\nexport ')[0];
    expect(body).toMatch(/revalidatePath\('\/(settings)?', 'layout'\)/);
  });

  test('a section keeps Settings lit in the menu, and the header says Settings', () => {
    expect(navIdForPath('/settings/data')).toBe('settings');
    expect(titleForPath('/settings/notifications')).toBe('Settings');
  });
});

describe('savings navigation', () => {
  test('sits under Recurring in the sidebar, and has its own tab on mobile', () => {
    const ids = NAV.map((item) => item.id)
    expect(ids.indexOf('savings')).toBe(ids.indexOf('recurring') + 1)

    const dock = readFileSync('components/shell/MobileNav.tsx', 'utf8')
    expect(dock).toContain("{ id: 'savings', label: 'Savings', icon: PiggyBank }")
    expect(dock).toContain("const MORE_IDS = new Set(['categories', 'insights', 'settings']);")
    expect(dock).toContain('const MORE = NAV.filter((item) => MORE_IDS.has(item.id));')
  })
})
