import { navIdForPath } from '@/components/shell/nav'

/** The pages that have a placeholder. Profile has its own, as it is a page of its own on phones. */
export const PLACEHOLDER_IDS = [
  'dashboard', 'transactions', 'recurring', 'savings', 'categories', 'insights', 'settings', 'profile',
] as const
export type PlaceholderId = (typeof PLACEHOLDER_IDS)[number]

/** A page that arrives sooner than this shows no placeholder. */
export const PLACEHOLDER_AFTER_MS = 200

/** The path in an address, without its search or hash. */
export const pathOf = (href: string) => href.split(/[?#]/)[0]

/**
 * The placeholder for a move to `href`, or null when the page stays: another month or search
 * on Transactions, or another section of Settings, which slides in by itself.
 */
export function placeholderFor(from: string, href: string): PlaceholderId | null {
  const to = pathOf(href)
  const id = navIdForPath(to)
  if (id === navIdForPath(from)) return null
  if (to === '/settings/profile') return 'profile'
  return PLACEHOLDER_IDS.find((known) => known === id) ?? null
}
