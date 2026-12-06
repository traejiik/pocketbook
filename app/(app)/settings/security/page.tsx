export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { SecuritySettings } from '../SecuritySettings';
import { ApiTokenSettings } from '../ApiTokenSettings';

export default async function SecuritySettingsPage() {
  const tokens = await prisma.apiToken.findMany({
    where: { revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true },
  });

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
    </div>
  );
}
