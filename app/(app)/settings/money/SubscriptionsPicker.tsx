'use client';

import { useOptimistic, useTransition } from 'react';
import { CardNote, RadioRow, SettingsCard } from '@/components/settings/rows';
import { notify } from '@/lib/ui-notify';
import { setSubscriptionsCategory } from '@/server-actions/settings';

export function SubscriptionsPicker({ categories, inUse }: { categories: { id: string; name: string }[]; inUse: string | null }) {
  // Goes back by itself when the save fails.
  const [chosen, setChosen] = useOptimistic(inUse);
  const [, startTransition] = useTransition();

  const pick = (id: string) => startTransition(async () => {
    setChosen(id);
    try {
      const result = await setSubscriptionsCategory(id);
      if ('error' in result) notify.error('Category not saved', { detail: result.error });
      else notify.success(`Subscriptions come from ${categories.find((c) => c.id === id)?.name}`);
    } catch {
      notify.error('Category not saved', { detail: 'Try again.' });
    }
  });

  return (
    <SettingsCard title="Pick a category">
      {categories.length === 0 ? <CardNote>Add an expense category first.</CardNote> : (
        <>
          <div role="radiogroup" aria-label="Subscriptions category">
            {categories.map((c) => (
              <RadioRow key={c.id} name="subscriptions" value={c.id} label={c.name} checked={chosen === c.id} onChange={pick} />
            ))}
          </div>
          <CardNote>Recurring groups this category’s rules together.</CardNote>
        </>
      )}
    </SettingsCard>
  );
}
