'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { ActionRow, CardNote, SettingsButtons, SettingsCard, SettingsField } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { Button } from '@/components/ui/button';
import type { CommonCurrency } from '@/lib/settings/currencies';
import { notify } from '@/lib/ui-notify';
import { addTrackedCurrency } from '@/server-actions/settings';

export function AddCurrency({ fxAutoSync, common }: { fxAutoSync: boolean; common: CommonCurrency[] }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const backToMoney = useBackTo('/settings/money');
  const ready = /^[A-Z]{3}$/.test(code);

  /** One from the list goes into the field too, so a refusal shows beside the code it is about. */
  function add(wanted: string) {
    setCode(wanted);
    setError('');
    startTransition(async () => {
      try {
        const result = await addTrackedCurrency(wanted);
        if ('error' in result) return setError(result.error);
        notify.success(`${wanted} added`);
        backToMoney();
      } catch {
        setError(`Could not add ${wanted}. Try again.`);
      }
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (ready && !pending) add(code);
  }

  return (
    <>
      <SettingsCard>
        <form onSubmit={submit}>
          <SettingsField
            id="currency-code" label="Currency code" placeholder="CHF" maxLength={3}
            autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '')); setError(''); }}
            readOnly={pending} error={error || undefined}
          />
          <CardNote>
            Enter a <strong className="font-semibold text-foreground">three-letter</strong> currency code for the new currency. The rate will be fetched when added.
            {!fxAutoSync && ' Automatic updates are off.'}
          </CardNote>
          <SettingsButtons><Button type="submit" disabled={pending || !ready}>{ready ? `Add ${code}` : 'Add currency'}</Button></SettingsButtons>
        </form>
      </SettingsCard>

      {common.length > 0 && (
        <SettingsCard title="Common currencies">
          {common.map((c) => (
            <ActionRow key={c.code} id={`add-${c.code}`} label={c.name} sub={c.code} action="Add" disabled={pending} onPress={() => add(c.code)} />
          ))}
        </SettingsCard>
      )}
    </>
  );
}
