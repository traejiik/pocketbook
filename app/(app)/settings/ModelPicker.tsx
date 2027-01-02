'use client';

import { useOptimistic, useTransition } from 'react';
import { RadioRow, SettingsCard } from '@/components/settings/rows';
import { notify } from '@/lib/ui-notify';
import { setOllamaModel } from '@/server-actions/settings';

function modelSize(bytes: number): string {
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)}\u00a0GB` : `${(bytes / 1e6).toFixed(0)}\u00a0MB`;
}

export function ModelPicker({ models, inUse }: { models: { name: string; size: number }[]; inUse: string }) {
  // Goes back by itself when the save fails.
  const [model, setModel] = useOptimistic(inUse);
  const [, startTransition] = useTransition();
  const known = models.some((m) => m.name === inUse);

  const pick = (name: string) => startTransition(async () => {
    setModel(name);
    try {
      await setOllamaModel(name);
      notify.success(`Insights now use ${name}`);
    } catch {
      notify.error('Model not changed', { detail: 'Try again.' });
    }
  });

  return (
    <SettingsCard title="Installed on Ollama">
      <div role="radiogroup" aria-label="Model">
        {!known && <RadioRow name="model" value={inUse} label={inUse} sub="In use, but not installed" checked={model === inUse} onChange={pick} />}
        {models.map((m) => (
          <RadioRow key={m.name} name="model" value={m.name} label={m.name} sub={modelSize(m.size)} checked={model === m.name} onChange={pick} />
        ))}
      </div>
    </SettingsCard>
  );
}
