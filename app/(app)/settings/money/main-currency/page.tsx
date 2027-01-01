export const dynamic = 'force-dynamic'

import { loadRates } from '@/lib/settings/rates';
import { MainCurrency } from '../MainCurrency';

export default async function MainCurrencyPage() {
  return <MainCurrency anchor={(await loadRates()).anchor} />;
}
