export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { StartingBalance } from '../StartingBalance';

export default async function StartingBalancePage() {
  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' } });
  return (
    <StartingBalance
      anchor={settings?.anchorCurrency ?? 'HUF'}
      saved={settings?.openingBalanceMonth
        ? { amount: Number(settings.openingBalance), currency: settings.openingBalanceCurrency, month: settings.openingBalanceMonth }
        : null}
    />
  );
}
