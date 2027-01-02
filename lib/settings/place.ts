import { SETTINGS_SECTIONS, type SettingsSectionId } from '@/components/shell/nav'

export type SettingsPlace = {
  /** Null on the list itself. */
  section: SettingsSectionId | null
  title: string
  /** Where the back button leads. */
  parent: { href: string; label: string } | null
  /** A page inside a section. */
  sub: boolean
}

const SUB_TITLES: Record<string, string> = {
  'money/main-currency': 'Main currency',
  'money/starting-balance': 'Starting balance',
  'money/subscriptions': 'Subscriptions',
  'money/add-currency': 'Add a currency',
  'insights/model': 'Model',
  'notifications/webhook': 'Webhook Configuration',
  'devices/connect': 'Connect a device',
  'devices/shortcuts': 'Set up Shortcuts',
  'data/auto-file-rules': 'Auto-file rules',
}

/** What a Settings address is called and where it goes back to. Null outside Settings. */
export function settingsPlace(pathname: string): SettingsPlace | null {
  const [root, id, ...rest] = pathname.split('/').filter(Boolean)
  if (root !== 'settings') return null
  const section = SETTINGS_SECTIONS.find((s) => s.id === id)
  if (!section) return { section: null, title: 'Settings', parent: null, sub: false }
  if (rest.length === 0) {
    return { section: section.id, title: section.label, parent: { href: '/settings', label: 'Settings' }, sub: false }
  }
  // A currency's page is named after its code. A device's address has only its id.
  const title = rest[0] === 'rates' && rest[1]
    ? decodeURIComponent(rest[1]).toUpperCase()
    : SUB_TITLES[`${section.id}/${rest[0]}`] ?? (section.id === 'devices' ? 'Device' : section.label)
  return { section: section.id, title, parent: { href: `/settings/${section.id}`, label: section.label }, sub: true }
}
