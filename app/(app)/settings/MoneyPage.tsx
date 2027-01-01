import { prisma } from '@/lib/prisma';
import { trackedCurrencies } from '@/lib/fx-path';
import { nextOccurrence } from '@/lib/operations/schedule';
import { loadSubscriptions } from '@/lib/recurring/load-subscriptions';
import { loadRates } from '@/lib/settings/rates';
import { MoneySettings } from './money/MoneySettings';

/** Money, at its own address and beside the list at `/settings`. */
export async function MoneyPage() {
  const [{ anchor, rows, fxAutoSync }, settings, { chosen }] = await Promise.all([
    loadRates(),
    prisma.appSettings.findUnique({
      where: { id: 'singleton' },
      select: { openingBalance: true, openingBalanceCurrency: true, openingBalanceMonth: true },
    }),
    loadSubscriptions(),
  ]);

  return (
    <MoneySettings
      anchor={anchor}
      fxAutoSync={fxAutoSync}
      opening={settings?.openingBalanceMonth
        ? { amount: Number(settings.openingBalance), currency: settings.openingBalanceCurrency, month: settings.openingBalanceMonth }
        : null}
      subscriptions={chosen?.name ?? null}
      currencies={trackedCurrencies(rows, anchor)}
      lastSync={rows.filter((r) => r.mode === 'AUTO').map((r) => r.updatedAt).sort().at(-1) ?? null}
      nextSync={nextOccurrence('fx-sync', new Date()).scheduledFor}
    />
  );
}
