export const dynamic = 'force-dynamic'

import { loadSubscriptions } from '@/lib/recurring/load-subscriptions';
import { SubscriptionsPicker } from '../SubscriptionsPicker';

export default async function SubscriptionsPage() {
  const { categories, chosen } = await loadSubscriptions();
  return <SubscriptionsPicker categories={categories} inUse={chosen?.id ?? null} />;
}
