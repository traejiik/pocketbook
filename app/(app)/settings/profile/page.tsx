export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { ownerOrder } from '@/lib/owner/order';
import { ProfileSettings } from '../ProfileSettings';

export default async function ProfileSettingsPage() {
  const [settings, owner] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { instanceName: true, showFullEmail: true } }),
    prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true } }),
  ]);

  return (
    <ProfileSettings displayName={owner?.displayName ?? ''} instanceName={settings?.instanceName ?? ''} showFullEmail={settings?.showFullEmail ?? false} />
  );
}
