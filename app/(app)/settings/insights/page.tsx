export const dynamic = 'force-dynamic'

import { Suspense } from 'react';
import { InfoRow, LinkRow, SettingsCard } from '@/components/settings/rows';
import { Skeleton } from '@/components/ui/skeleton';
import { notesPerMonthOf } from '@/lib/checkpoints';
import { pingOllama } from '@/lib/insights/ollama';
import { prisma } from '@/lib/prisma';
import { CheckIns } from '../InsightsSettings';

export default async function InsightsSettingsPage() {
  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  const url = settings?.ollamaUrl ?? 'http://ollama:11434';

  return (
    <>
      <CheckIns perMonth={notesPerMonthOf(settings?.insightsPerMonth)} />
      <SettingsCard title="Configuration">
        <LinkRow href="/settings/insights/model" label="Model" value={settings?.ollamaModel ?? 'llama3.1:8b'} />
        <Suspense fallback={<InfoRow label="Ollama" sub={url} value={<Skeleton className="h-4 w-20" />} />}>
          <OllamaRow url={url} />
        </Suspense>
      </SettingsCard>
    </>
  );
}

/** Ollama can take three seconds to not answer, so the page never waits for it. */
async function OllamaRow({ url }: { url: string }) {
  const connected = await pingOllama(url);
  return <InfoRow label="Ollama" sub={url} value={connected ? 'Connected' : 'Not connected'} tone={connected ? undefined : 'danger'} />;
}
