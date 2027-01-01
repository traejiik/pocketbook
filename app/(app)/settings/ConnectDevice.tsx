'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { CardNote, CopyRow, SettingsButtons, SettingsCard, SettingsField, SwitchRow } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { Button } from '@/components/ui/button';
import { API_SCOPES, API_SCOPE_LABELS, type ApiScope } from '@/lib/api/scopes';
import { createApiToken } from '@/server-actions/api-tokens';

/**
 * A bearer token for `/api/v1`, used by the iOS Shortcuts that log payments. It is
 * shown once, here, in the answer to creating it: only its hash is stored.
 */
export function ConnectDevice() {
  const [name, setName] = useState('iPhone');
  const [scopes, setScopes] = useState<readonly ApiScope[]>(API_SCOPES);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const backToDevices = useBackTo('/settings/devices');

  function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    startTransition(async () => {
      try {
        const result = await createApiToken({ name, scopes: [...scopes] });
        if ('error' in result) return setError(result.error);
        setToken(result.token);
      } catch {
        setError('Could not create a token. Try again.');
      }
    });
  }

  if (token) {
    return (
      <SettingsCard title={`Token for ${name.trim()}`}>
        <CopyRow label="Token" value={token} copyLabel="token" />
        <CardNote role="status">You won’t see this again. Paste it into your shortcut now.</CardNote>
        <SettingsButtons><Button onClick={backToDevices}>Done</Button></SettingsButtons>
      </SettingsCard>
    );
  }

  return (
    <SettingsCard title="New token">
      <form onSubmit={submit}>
        <SettingsField
          id="device-name" label="Device name" maxLength={60} autoComplete="off"
          value={name} onChange={(e) => setName(e.target.value)} readOnly={pending} error={error || undefined}
        />
        {API_SCOPES.map((scope) => (
          <SwitchRow
            key={scope}
            id={`scope-${scope}`}
            label={API_SCOPE_LABELS[scope]}
            checked={scopes.includes(scope)}
            disabled={pending}
            onChange={(on) => setScopes(API_SCOPES.filter((s) => (s === scope ? on : scopes.includes(s))))}
          />
        ))}
        <SettingsButtons>
          <Button type="submit" disabled={pending || !name.trim() || scopes.length === 0}>Create token</Button>
        </SettingsButtons>
      </form>
    </SettingsCard>
  );
}
