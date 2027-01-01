export const dynamic = 'force-dynamic'

import { notFound, redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { DeviceDetails } from '../../DeviceDetails';

export default async function DevicePage({ params }: { params: Promise<{ id: string }> }) {
  const device = await prisma.apiToken.findUnique({
    where: { id: (await params).id },
    select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true, revokedAt: true },
  });
  if (!device) notFound();
  // Also what is drawn for a moment after it is disconnected here, so not a 404.
  if (device.revokedAt) redirect('/settings/devices');

  return (
    <DeviceDetails
      id={device.id}
      name={device.name}
      prefix={device.prefix}
      scopes={device.scopes}
      createdAt={device.createdAt.toISOString()}
      lastUsedAt={device.lastUsedAt?.toISOString() ?? null}
    />
  );
}
