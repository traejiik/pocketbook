'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { CardNote, SettingsButtons, SettingsCard, SettingsField } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/ui-notify';
import { addTrackedCurrency } from '@/server-actions/settings';

export function AddCurrency({ fxAutoSync }: { fxAutoSync: boolean }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const backToMoney = useBackTo('/settings/money');
  const ready = /^[A-Z]{3}$/.test(code);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setError('');
    startTransition(async () => {
      try {
        const result = await addTrackedCurrency(code);
        if ('error' in result) return setError(result.error);
        notify.success(`${code} added`);
        backToMoney();
      } catch {
        setError(`Could not add ${code}. Try again.`);
      }
    });
  }

  return (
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
  );
}
