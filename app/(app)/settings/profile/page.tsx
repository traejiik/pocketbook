export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { ownerOrder } from '@/lib/owner/order';
import { OwnerNamesSettings } from '../OwnerNamesSettings';
import { SecuritySettings } from '../SecuritySettings';

export default async function ProfileSettingsPage() {
  const [settings, owner] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { instanceName: true } }),
    prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true } }),
  ]);

  return (
    <div className="space-y-7">
      <OwnerNamesSettings displayName={owner?.displayName ?? ''} instanceName={settings?.instanceName ?? ''} />
      <SecuritySettings />
    </div>
  );
}
