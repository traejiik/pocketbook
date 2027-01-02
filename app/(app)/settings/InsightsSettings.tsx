'use client';

import { PickRow, SettingsCard } from '@/components/settings/rows';
import { useSaved } from '@/components/settings/use-saved';
import { NOTES_PER_MONTH, type NotesPerMonth } from '@/lib/checkpoints';
import { setInsightsPerMonth } from '@/server-actions/settings';

const WHEN: Record<NotesPerMonth, string> = {
  0: 'Only when you ask',
  1: 'The last day, written overnight',
  3: 'The 10th, 20th and last day, written overnight',
  4: 'The 7th, 14th, 21st and last day, written overnight',
};

export function CheckIns({ perMonth }: { perMonth: NotesPerMonth }) {
  const [value, setValue] = useSaved(perMonth, setInsightsPerMonth, 'Check-ins not changed');
  return (
    <SettingsCard title="Check-ins">
      <PickRow
        stack
        label="Notes per month"
        sub={WHEN[value]}
        options={NOTES_PER_MONTH.map((n) => ({ label: n === 0 ? 'Off' : String(n), value: n }))}
        value={value}
        onChange={setValue}
      />
    </SettingsCard>
  );
}
