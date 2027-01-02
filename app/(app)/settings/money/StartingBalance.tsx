'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { CardNote, PickRow, SETTINGS_INPUT, SettingsButtons, SettingsCard, SettingsField } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { MAIN_CURRENCIES } from '@/lib/settings/currencies';
import { monthTitle, type OpeningBalance } from '@/lib/settings/opening';
import { parseSignedAmount, signedAmountText } from '@/lib/transactions/amount-input';
import { notify } from '@/lib/ui-notify';
import { clearOpeningBalance, setOpeningBalance } from '@/server-actions/settings';

export function StartingBalance({ saved, anchor }: { saved: OpeningBalance | null; anchor: string }) {
  const [amount, setAmount] = useState(saved ? signedAmountText(saved.amount) : '');
  const [currency, setCurrency] = useState(saved?.currency ?? anchor);
  const [month, setMonth] = useState(saved?.month ?? '');
  const [pending, startTransition] = useTransition();
  const backToMoney = useBackTo('/settings/money');

  const value = parseSignedAmount(amount);
  const same = saved && saved.amount === value && saved.currency === currency && saved.month === month;

  const run = (write: () => Promise<void>, done: string) => startTransition(async () => {
    try {
      await write();
      notify.success(done);
      backToMoney();
    } catch {
      notify.error('Starting balance not saved', { detail: 'Try again.' });
    }
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (value === null || !month || same) return;
    run(() => setOpeningBalance({ amount: value, currency, month }), 'Starting balance saved');
  }

  return (
    <SettingsCard title="What you had">
      <form onSubmit={submit}>
        <div className="grid gap-x-4 md:grid-cols-2">
          {/* No `inputMode`: the iPhone's number pad has no minus. */}
          <SettingsField id="opening-amount" label="Amount" autoComplete="off" placeholder="0"
            value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,\s\-−]/g, ''))} readOnly={pending} />
          <SettingsField id="opening-month" label="From the start of">
            {/* The calendar works in days; any day picked stands for its month. */}
            <DatePicker
              id="opening-month"
              className={SETTINGS_INPUT}
              placeholder="Pick a month"
              value={month && `${month}-01`}
              display={month ? monthTitle(month) : undefined}
              onChange={(day) => setMonth(day.slice(0, 7))}
            />
          </SettingsField>
        </div>
        <PickRow stack label="Currency" value={currency} onChange={setCurrency} options={MAIN_CURRENCIES.map((c) => ({ label: c.code, value: c.code as string }))} />
        <CardNote>Each month carries on from here. Earlier transactions aren’t counted again.</CardNote>
        <SettingsButtons>
          {saved && <Button type="button" variant="secondary" disabled={pending} onClick={() => run(clearOpeningBalance, 'Starting balance cleared')}>Clear</Button>}
          <Button type="submit" disabled={pending || value === null || !month || !!same}>Save</Button>
        </SettingsButtons>
      </form>
    </SettingsCard>
  );
}
