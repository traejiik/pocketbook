export const dynamic = 'force-dynamic'

import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { SecuritySettings } from '../SecuritySettings';
import { ApiTokenSettings } from '../ApiTokenSettings';
import { ShortcutsGuide } from '../ShortcutsGuide';

// The address a phone uses: the configured public URL, else the one this page was
// reached on (development, or an instance without PB_AUTH_URL).
async function publicBaseUrl(): Promise<string> {
  const configured = process.env.PB_AUTH_URL || process.env.AUTH_URL;
  if (configured) return configured.replace(/\/+$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export default async function SecuritySettingsPage() {
  const [tokens, baseUrl] = await Promise.all([prisma.apiToken.findMany({
    where: { revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true },
  }), publicBaseUrl()]);

  return (
    <div className="motion-rise space-y-7">
      <SecuritySettings />
      <ApiTokenSettings
        tokens={tokens.map((t) => ({
          ...t,
          createdAt: t.createdAt.toISOString(),
          lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
        }))}
      />
      <ShortcutsGuide baseUrl={baseUrl} />
    </div>
  );
}
