export const dynamic = 'force-dynamic'

import { CardNote, LinkRow, SettingsCard } from '@/components/settings/rows';
import { When } from '@/components/ui/when';
import { prisma } from '@/lib/prisma';
import { devicePowers } from '@/lib/settings/devices';

export default async function DevicesPage() {
  const devices = await prisma.apiToken.findMany({
    where: { revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, scopes: true, lastUsedAt: true },
  });

  return (
    <>
      <SettingsCard title="Connected">
        {devices.length === 0 && <CardNote>Nothing is connected yet.</CardNote>}
        {devices.map((device) => (
          <LinkRow
            key={device.id}
            href={`/settings/devices/${device.id}`}
            label={device.name}
            sub={devicePowers(device.scopes)}
            value={device.lastUsedAt ? <>Used <When iso={device.lastUsedAt.toISOString()} show="day" /></> : 'Not used yet'}
          />
        ))}
        <LinkRow href="/settings/devices/connect" label="Connect a device" />
      </SettingsCard>
      <SettingsCard title="iOS Shortcuts">
        <LinkRow href="/settings/devices/shortcuts" label="Set up Shortcuts" sub="Log Apple Pay payments by themselves" value="3 guides" />
      </SettingsCard>
    </>
  );
}
