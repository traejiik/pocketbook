'use client';

import { useState, useTransition } from 'react';
import { ActionRow, InfoRow, SettingsCard } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { QuestionCard } from '@/components/ui/question-panel';
import { When } from '@/components/ui/when';
import { API_SCOPES, API_SCOPE_LABELS } from '@/lib/api/scopes';
import { notify } from '@/lib/ui-notify';
import { revokeApiToken } from '@/server-actions/api-tokens';

interface DeviceDetailsProps {
  id: string;
  name: string;
  /** How its token begins, to tell two devices apart. */
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

export function DeviceDetails({ id, name, prefix, scopes, createdAt, lastUsedAt }: DeviceDetailsProps) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const backToDevices = useBackTo('/settings/devices');

  const disconnect = () => startTransition(async () => {
    try {
      const result = await revokeApiToken(id);
      if ('error' in result) return void notify.error(`${name} not disconnected`, { detail: result.error });
      notify.success(`${name} disconnected`);
      backToDevices();
    } catch {
      notify.error(`${name} not disconnected`, { detail: 'Try again.' });
    }
  });

  return (
    <>
      <SettingsCard title={name} dim={asking}>
        {API_SCOPES.map((scope) => (
          <InfoRow key={scope} label={`Can ${API_SCOPE_LABELS[scope].toLowerCase()}`} value={scopes.includes(scope) ? 'Yes' : 'No'} />
        ))}
        <InfoRow label="Connected" value={<When iso={createdAt} show="day" capital />} />
        <InfoRow label="Last used" value={lastUsedAt ? <When iso={lastUsedAt} show="day" capital /> : 'Not yet'} />
        <InfoRow label="Token starts with" value={<span className="mono">{prefix}</span>} />
      </SettingsCard>

      {asking ? (
        <QuestionCard
          title={`Disconnect ${name}?`}
          description="Its shortcuts stop working straight away. Payments after this aren’t logged until you connect it again."
          confirmLabel="Disconnect"
          pending={pending}
          returnTo="disconnect-device"
          onKeep={() => setAsking(false)}
          onConfirm={disconnect}
        />
      ) : (
        <SettingsCard>
          <ActionRow id="disconnect-device" tone="danger" label={`Disconnect ${name}`} action="Disconnect" onPress={() => setAsking(true)} />
        </SettingsCard>
      )}
    </>
  );
}
