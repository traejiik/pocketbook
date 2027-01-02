import { auth } from '@/lib/auth';
import { readNotificationConfig } from '@/lib/notifications/config';
import { readBackupStatus } from '@/lib/operations/backup';
import { ownerOrder } from '@/lib/owner/order';
import { notesPerMonthOf } from '@/lib/checkpoints';
import { prisma } from '@/lib/prisma';
import { dataLine, devicesLine, insightsLine, moneyLine, notificationsLine } from '@/lib/settings/summary';
import { appVersion } from '@/lib/version';
import { SectionList } from './SectionList';
import { SettingsFrame } from './SettingsFrame';

// Shared by every Settings page, so the list stays put while pages change beside it. It is
// not read again on the way: a settings write refreshes it with `revalidatePath('/settings', 'layout')`.
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const [session, settings, owner, newestRate, notifications, devices, backup] = await Promise.all([
    auth(),
    prisma.appSettings.findUnique({ where: { id: 'singleton' } }),
    prisma.user.findFirst({ orderBy: ownerOrder, select: { displayName: true } }),
    prisma.exchangeRate.findFirst({ where: { mode: 'AUTO' }, orderBy: { updatedAt: 'desc' }, select: { updatedAt: true } }),
    readNotificationConfig(),
    prisma.apiToken.findMany({ where: { revokedAt: null }, orderBy: { createdAt: 'desc' }, select: { name: true } }),
    readBackupStatus(),
  ]);
  const name = owner?.displayName?.trim() || 'Your name';

  return (
    <SettingsFrame
      list={
        <SectionList
          name={name}
          initial={(owner?.displayName?.trim() || session?.user?.email || 'U').charAt(0).toUpperCase()}
          about={`${settings?.instanceName?.trim() || 'Pocketbook'} • ${appVersion()}`}
          lines={{
            money: moneyLine({
              anchor: settings?.anchorCurrency ?? 'HUF',
              fxAutoSync: settings?.fxAutoSync ?? true,
              lastSync: newestRate?.updatedAt.toISOString() ?? null,
            }),
            insights: insightsLine(notesPerMonthOf(settings?.insightsPerMonth)),
            notifications: notificationsLine(notifications.config),
            devices: devicesLine(devices.map((d) => d.name)),
            data: dataLine(backup),
          }}
        />
      }
    >
      {children}
    </SettingsFrame>
  );
}
