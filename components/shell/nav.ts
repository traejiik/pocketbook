import {
  LayoutGrid,
  List,
  Repeat,
  CalendarDays,
  PiggyBank,
  Tag,
  Sparkles,
  Settings,
  User,
  ArrowLeftRight,
  Bell,
  Smartphone,
  Archive,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  /** Also its address: `/<id>`. */
  id: string;
  label: string;
  icon: LucideIcon;
}

export type SettingsSectionId = 'profile' | 'money' | 'insights' | 'notifications' | 'devices' | 'data';

// The one list of Settings sections, at `/settings/<id>`. Settings itself shows them; no menu does.
export const SETTINGS_SECTIONS: { id: SettingsSectionId; label: string; icon: LucideIcon }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'money', label: 'Money', icon: ArrowLeftRight },
  { id: 'insights', label: 'Insights', icon: Sparkles },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'data', label: 'Data', icon: Archive },
];

// Single source of truth for primary navigation (sidebar, tablet rail,
// mobile top bar + tab bar). Dashboard uses the 4-square grid glyph per v5.
export const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: List },
  { id: 'recurring', label: 'Recurring', icon: Repeat },
  { id: 'renewals', label: 'Renewals', icon: CalendarDays },
  { id: 'savings', label: 'Savings', icon: PiggyBank },
  { id: 'categories', label: 'Categories', icon: Tag },
  { id: 'insights', label: 'Insights', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const TITLES: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.id, n.label]));

/** Active nav id from a pathname (`/transactions?q=…` → `transactions`). */
export function navIdForPath(pathname: string): string {
  const seg = pathname.split('/').filter(Boolean)[0] ?? 'dashboard';
  return seg;
}

/** Row of the current page in NAV, or -1 when the address is not in the menu. */
export function navIndexForPath(pathname: string): number {
  const id = navIdForPath(pathname);
  return NAV.findIndex((item) => item.id === id);
}

/** Page title for the header, and the mobile top bar outside Settings. */
export function titleForPath(pathname: string): string {
  return TITLES[navIdForPath(pathname)] ?? 'Pocketbook';
}
