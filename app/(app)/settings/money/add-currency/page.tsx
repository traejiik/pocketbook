export const dynamic = 'force-dynamic'

import { prisma } from '@/lib/prisma';
import { AddCurrency } from '../AddCurrency';

export default async function AddCurrencyPage() {
  const settings = await prisma.appSettings.findUnique({ where: { id: 'singleton' }, select: { fxAutoSync: true } });
  return <AddCurrency fxAutoSync={settings?.fxAutoSync ?? true} />;
}
