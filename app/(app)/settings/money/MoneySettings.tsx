'use client';

import { useTransition } from 'react';
import { LinkRow, SettingsCard, SwitchRow } from '@/components/settings/rows';
import { useSaved } from '@/components/settings/use-saved';
import { When } from '@/components/ui/when';
import { fmtAnchor, fmtRate } from '@/lib/format';
import type { Tracked } from '@/lib/fx-path';
import { monthTitle, type OpeningBalance } from '@/lib/settings/opening';
import { notify } from '@/lib/ui-notify';
import { forceFxSync, setFxAutoSync } from '@/server-actions/settings';

interface MoneySettingsProps {
  anchor: string;
  fxAutoSync: boolean;
  opening: OpeningBalance | null;
  /** The name of the category that holds subscriptions. */
  subscriptions: string | null;
  currencies: Tracked[];
  /** When a rate last arrived by itself. */
  lastSync: string | null;
  /** Any coming daily update: only its time is shown. */
  nextSync: string;
}

export function MoneySettings({ anchor, fxAutoSync, opening, subscriptions, currencies, lastSync, nextSync }: MoneySettingsProps) {
  const [auto, setAuto] = useSaved(fxAutoSync, setFxAutoSync, 'Daily rates not changed');
  const [syncing, startSync] = useTransition();

  const syncNow = () => startSync(async () => {
    try {
      const { synced } = await forceFxSync();
      if (synced === 0) notify.error('Rates not updated', { detail: 'None could be fetched, so yours are as they were.' });
      else notify.success('Rates updated');
    } catch {
      notify.error('Rates not updated', { detail: 'Try again.' });
    }
  });

  return (
    <>
      <SettingsCard title="Your money">
        <LinkRow href="/settings/money/main-currency" label="Main currency" sub="Every total uses it" value={anchor} />
        <LinkRow
          href="/settings/money/starting-balance"
          label="Starting balance"
          sub={opening ? `From 1 ${monthTitle(opening.month)}` : 'Totals start from zero'}
          value={opening ? fmtAnchor(opening.amount, opening.currency) : 'Not set'}
        />
        <LinkRow href="/settings/money/subscriptions" label="Subscriptions" sub="Grouped on Recurring" value={subscriptions ?? 'Not set'} />
      </SettingsCard>

      <SettingsCard title="Exchange rates">
        <SwitchRow id="fx-daily" label="Update rates daily" sub={<>At <When iso={nextSync} show="time" />, from the ECB</>} checked={auto} onChange={setAuto} />
        {currencies.map((c) => (
          <LinkRow
            key={c.code}
            href={`/settings/money/rates/${c.code}`}
            label={c.code}
            sub={c.mode === 'MANUAL' ? 'Set by hand' : !auto ? 'Updates are off' : c.updatedAt ? <>Updated <When iso={c.updatedAt} show="day" /></> : 'Waiting for a rate'}
            value={c.rate === null ? 'No rate yet' : fmtRate(c.rate, anchor)}
          />
        ))}
        <LinkRow href="/settings/money/add-currency" label="Add a currency" />
        <p className="tabular flex min-h-7 flex-wrap items-center gap-x-1.5 pt-1.5 pb-0.5 text-[12.5px] leading-[18px] text-muted-foreground">
          <span role="status">{syncing ? 'Updating the rates' : lastSync ? <>Last synced <When iso={lastSync} /></> : 'Not synced yet'}</span>
          <span aria-hidden="true">·</span>
          {/* A link to look at, a button to use, and 44px to press. */}
          <button
            type="button"
            disabled={syncing}
            onClick={syncNow}
            className="relative rounded-[4px] font-medium text-primary underline underline-offset-3 outline-hidden after:absolute after:-inset-x-2 after:-inset-y-[13px] focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
          >Sync now</button>
        </p>
      </SettingsCard>
    </>
  );
}
