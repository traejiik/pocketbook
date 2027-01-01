export const dynamic = 'force-dynamic'

import { readNotificationConfig, toAuthenticatedNotificationSettings } from '@/lib/notifications/config';
import { WebhookSettings } from '../../WebhookSettings';

export default async function WebhookPage() {
  const { config, status } = await readNotificationConfig();
  return <WebhookSettings initialSettings={toAuthenticatedNotificationSettings(config, status)} />;
}
