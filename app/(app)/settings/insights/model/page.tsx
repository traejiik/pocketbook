export const dynamic = 'force-dynamic'

import { Suspense } from 'react';
import { CardNote, InfoRow, SettingsCard } from '@/components/settings/rows';
import { Skeleton } from '@/components/ui/skeleton';
import { installedModels } from '@/lib/insights/installed-models';
import { prisma } from '@/lib/prisma';
import { ModelPicker } from '../../ModelPicker';

export default async function ModelPage() {
  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  return (
    <Suspense fallback={<ModelsSkeleton />}>
      <Models url={settings?.ollamaUrl ?? 'http://ollama:11434'} inUse={settings?.ollamaModel ?? 'llama3.1:8b'} />
    </Suspense>
  );
}

async function Models({ url, inUse }: { url: string; inUse: string }) {
  const models = await installedModels(url);
  if (models?.length) return <ModelPicker models={models.map(({ name, size }) => ({ name, size }))} inUse={inUse} />;
  return (
    <SettingsCard title="Installed on Ollama">
      <InfoRow label="In use" value={inUse} />
      <CardNote>{models ? 'Ollama has no models yet.' : 'Connect Ollama to see what is installed.'}</CardNote>
    </SettingsCard>
  );
}

function ModelsSkeleton() {
  return (
    <SettingsCard title="Installed on Ollama">
      {[0, 1, 2].map((row) => (
        <div key={row} data-row className="flex min-h-[60px] items-center gap-3">
          <Skeleton className="size-[22px] rounded-full" />
          <Skeleton className="h-4 w-36" />
        </div>
      ))}
    </SettingsCard>
  );
}
