export const dynamic = 'force-dynamic'

import { readNotificationConfig, toAuthenticatedNotificationSettings } from '@/lib/notifications/config';
import { NotificationSettings } from '../NotificationSettings';

export default async function NotificationSettingsPage() {
  const { config, status } = await readNotificationConfig();
  const { enabled, events, username, configured, identityVerified } = toAuthenticatedNotificationSettings(config, status);
  // The webhook's address is only sent to the page that edits it.
  return <NotificationSettings enabled={enabled} events={events} username={username} configured={configured} tested={identityVerified} />;
}
