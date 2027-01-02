'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { ActionRow, CardNote, InfoRow, PickRow, SettingsButtons, SettingsCard, SettingsField } from '@/components/settings/rows';
import { useBackTo } from '@/components/settings/use-back-to';
import { Button } from '@/components/ui/button';
import { QuestionCard } from '@/components/ui/question-panel';
import { When } from '@/components/ui/when';
import { fmtRate } from '@/lib/format';
import type { Tracked } from '@/lib/fx-path';
import { MAIN_CURRENCIES } from '@/lib/settings/currencies';
import { parseRate } from '@/lib/settings/rate-input';
import { notify } from '@/lib/ui-notify';
import { followDailyRate, removeTrackedCurrency, setManualRate } from '@/server-actions/settings';

/** What stopping a currency does. Only the four main ones can have recurring rules. */
export function stopTrackingText(code: string, openingCurrency: string | null): string {
  return [
    MAIN_CURRENCIES.some((c) => c.code === code) && `Recurring rules and new payments in ${code} drop out of your totals until you add it again.`,
    'Past transactions keep their value.',
    openingCurrency === code && `Your starting balance is in ${code}, so your balance can’t be worked out until then.`,
  ].filter(Boolean).join(' ');
}

const rateText = (rate: number | null) => (rate === null ? '' : String(Number(rate.toPrecision(8))));

export function CurrencyRate({ currency, anchor, fxAutoSync, openingCurrency }: {
  currency: Tracked;
  anchor: string;
  fxAutoSync: boolean;
  /** The starting balance's currency, when there is one. */
  openingCurrency: string | null;
}) {
  const { code, rate, mode, updatedAt } = currency;
  const [byHand, setByHand] = useState(mode === 'MANUAL');
  const [text, setText] = useState(rateText(rate));
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const backToMoney = useBackTo('/settings/money');
  const typed = parseRate(text);

  const run = (write: () => Promise<{ ok: true } | { error: string }>, done: () => void, failed = `Rate for ${code} not saved`) => startTransition(async () => {
    try {
      const result = await write();
      if ('error' in result) return void notify.error(failed, { detail: result.error });
      done();
    } catch {
      notify.error(failed, { detail: 'Try again.' });
    }
  });

  const pick = (how: 'day' | 'hand') => {
    if (how === 'hand') {
      setText(rateText(rate));
      return setByHand(true);
    }
    // Nothing was saved by hand yet, so there is nothing to undo.
    if (mode === 'AUTO') return setByHand(false);
    run(() => followDailyRate(code), () => {
      setByHand(false);
      notify.success(fxAutoSync ? `${code} follows the daily rate` : `${code} has today’s rate`);
    });
  };

  function save(event: FormEvent) {
    event.preventDefault();
    if (typed === null) return;
    run(() => setManualRate(code, typed), () => notify.success(`Rate for ${code} saved`));
  }

  return (
    <>
      <SettingsCard title="Rate" dim={asking}>
        <PickRow
          label="Rate Updates"
          options={[{ label: 'Auto', value: 'day' }, { label: 'Manual', value: 'hand' }]}
          value={byHand ? 'hand' : 'day'}
          disabled={pending}
          onChange={pick}
        />
        {byHand ? (
          <form onSubmit={save}>
            <SettingsField
              id="manual-rate" label={`1 ${code} in ${MAIN_CURRENCIES.find((c) => c.code === anchor)?.plural ?? anchor}`}
              inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} readOnly={pending}
              error={text && typed === null ? 'Enter a rate above zero.' : undefined}
            />
            <CardNote>Past transactions keep the rate they were saved with.</CardNote>
            <SettingsButtons>
              <Button type="submit" disabled={pending || typed === null || (mode === 'MANUAL' && typed === rate)}>Save rate</Button>
            </SettingsButtons>
          </form>
        ) : (
          <>
            <InfoRow
              label="Exchange rate"
              sub={!fxAutoSync ? 'Automatic updates are off' : updatedAt ? <>Updated <When iso={updatedAt} /></> : undefined}
              value={rate === null ? 'No rate yet' : `1 ${code} = ${fmtRate(rate, anchor)}`}
            />
            <CardNote>Past transactions keep the rate they were saved with.</CardNote>
          </>
        )}
      </SettingsCard>

      {asking ? (
        <QuestionCard
          title={`Stop tracking ${code}?`}
          description={stopTrackingText(code, openingCurrency)}
          confirmLabel="Remove"
          pending={pending}
          returnTo="stop-tracking"
          onKeep={() => setAsking(false)}
          onConfirm={() => run(() => removeTrackedCurrency(code), () => {
            notify.success(`${code} removed`);
            backToMoney();
          }, `${code} not removed`)}
        />
      ) : (
        <SettingsCard>
          <ActionRow id="stop-tracking" tone="danger" label={`Stop tracking ${code}`} action="Remove" onPress={() => setAsking(true)} />
        </SettingsCard>
      )}
    </>
  );
}
