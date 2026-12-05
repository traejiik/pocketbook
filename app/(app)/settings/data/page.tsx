export const dynamic = 'force-dynamic'

import { getDatabaseSize } from '@/server-actions/settings';
import { readBackupStatus } from '@/lib/operations/backup';
import { nextOccurrence } from '@/lib/operations/schedule';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DataSettings } from '../DataSettings';
import { prisma } from '@/lib/prisma';

export default async function DataSettingsPage() {
  const [dbSize, backupStatus, rules] = await Promise.all([
    getDatabaseSize(),
    readBackupStatus(),
    prisma.categoryRule.findMany({
      orderBy: [{ category: { name: 'asc' } }, { pattern: 'asc' }],
      select: {
        id: true, pattern: true, match: true, hitCount: true, lastMatchedAt: true,
        category: { select: { name: true, color: true } },
      },
    }),
  ]);

  return (
    <DataSettings
      backupStatus={backupStatus}
      nextBackupRun={nextOccurrence('backup', new Date()).scheduledFor}
      dbSize={dbSize}
      rules={rules.map((r) => ({ ...r, lastMatchedAt: r.lastMatchedAt?.toISOString() ?? null }))}
      version={`v${JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf-8')).version}`}
    />
  );
}
