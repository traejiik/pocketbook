export const dynamic = 'force-dynamic'

import { trackedCurrencies } from '@/lib/fx-path';
import { currenciesToOffer } from '@/lib/settings/currencies';
import { loadRates } from '@/lib/settings/rates';
import { AddCurrency } from '../AddCurrency';

export default async function AddCurrencyPage() {
  const { anchor, rows, fxAutoSync } = await loadRates();
  const inUse = [anchor, ...trackedCurrencies(rows, anchor).map((c) => c.code)];
  return <AddCurrency fxAutoSync={fxAutoSync} common={currenciesToOffer(inUse)} />;
}
