'use client';

import { useState, useTransition } from 'react';
import { RadioRow, SettingsCard } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { QuestionCard } from '@/components/ui/question-panel';
import { MAIN_CURRENCIES } from '@/lib/settings/currencies';
import { notify } from '@/lib/ui-notify';
import { setAnchorCurrency } from '@/server-actions/settings';

export function MainCurrency({ anchor }: { anchor: string }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const backToMoney = useBackTo('/settings/money');

  const switchTo = (code: string) => startTransition(async () => {
    try {
      const result = await setAnchorCurrency(code);
      if ('error' in result) return void notify.error('Main currency not changed', { detail: result.error });
      notify.success(`Main currency is now ${code}`);
      backToMoney();
    } catch {
      notify.error('Main currency not changed', { detail: 'Try again.' });
    }
  });

  return (
    <>
      <SettingsCard title="Pick one" dim={asking !== null}>
        <div role="radiogroup" aria-label="Main currency">
          {MAIN_CURRENCIES.map((c) => (
            <RadioRow
              key={c.code}
              name="main-currency"
              value={c.code}
              label={c.code}
              sub={c.name}
              checked={(asking ?? anchor) === c.code}
              onChange={(code) => code !== anchor && setAsking(code)}
            />
          ))}
        </div>
      </SettingsCard>
      {asking && (
        <QuestionCard
          tone="plain"
          title={`Switch to ${asking}?`}
          description="Every transaction is converted again at today’s rates, once. After that, past totals stay fixed again."
          keepLabel={`Keep ${anchor}`}
          confirmLabel="Switch"
          pending={pending}
          // Not the current one: the arrow keys would then never get past the option next to it.
          returnTo={`main-currency-${asking}`}
          onKeep={() => setAsking(null)}
          onConfirm={() => switchTo(asking)}
        />
      )}
    </>
  );
}
