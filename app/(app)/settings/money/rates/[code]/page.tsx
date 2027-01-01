export const dynamic = 'force-dynamic'

import { notFound, redirect } from 'next/navigation';
import { trackedCurrencies } from '@/lib/fx-path';
import { prisma } from '@/lib/prisma';
import { loadRates } from '@/lib/settings/rates';
import { CurrencyRate } from '../../CurrencyRate';

export default async function CurrencyRatePage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) notFound();

  const [{ anchor, rows, fxAutoSync }, settings] = await Promise.all([
    loadRates(),
    prisma.appSettings.findUnique({
      where: { id: 'singleton' },
      select: { openingBalanceCurrency: true, openingBalanceMonth: true },
    }),
  ]);
  const currency = trackedCurrencies(rows, anchor).find((t) => t.code === code);
  // Also what is drawn for a moment after it is removed here, so not a 404.
  if (!currency) redirect('/settings/money');

  return (
    <CurrencyRate
      currency={currency}
      anchor={anchor}
      fxAutoSync={fxAutoSync}
      openingCurrency={settings?.openingBalanceMonth ? settings.openingBalanceCurrency : null}
    />
  );
}
