'use client';

import { SettingsCard, SwitchRow } from '@/components/settings/rows';
import { useSavedSwitch } from '@/components/settings/use-saved-switch';
import { setAutoInsights } from '@/server-actions/settings';

export function CheckIns({ auto }: { auto: boolean }) {
  const [on, setOn] = useSavedSwitch(auto, setAutoInsights);
  return (
    <SettingsCard title="Check-ins">
      <SwitchRow id="auto-insights" label="Write check-ins" sub="On the 1st of each month" checked={on} onChange={setOn} />
    </SettingsCard>
  );
}
