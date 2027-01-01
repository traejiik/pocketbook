export const dynamic = 'force-dynamic'

import { MoneyPage } from './MoneyPage';

// The list, which the layout draws. From 768px Money is open beside it; phones hide it.
export default function SettingsPage() {
  return <MoneyPage />;
}
