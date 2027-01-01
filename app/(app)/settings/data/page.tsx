export const dynamic = 'force-dynamic'

import { readBackupStatus } from '@/lib/operations/backup';
import { nextOccurrence } from '@/lib/operations/schedule';
import { prisma } from '@/lib/prisma';
import { getDatabaseSize } from '@/server-actions/settings';
import { DataSettings } from '../DataSettings';

export default async function DataSettingsPage() {
  const [dbSize, backupStatus, ruleCount] = await Promise.all([
    getDatabaseSize(),
    readBackupStatus(),
    prisma.categoryRule.count(),
  ]);

  return (
    <DataSettings
      backupStatus={backupStatus}
      nextBackupRun={nextOccurrence('backup', new Date()).scheduledFor}
      dbSize={dbSize}
      ruleCount={ruleCount}
    />
  );
}
