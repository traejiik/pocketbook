// What an `/api/v1` token may do. Client-safe: the Settings token form lists these.

export const API_SCOPES = ['transactions:create', 'categories:read'] as const
export type ApiScope = (typeof API_SCOPES)[number]

export const API_SCOPE_LABELS: Record<ApiScope, string> = {
  'transactions:create': 'Log transactions',
  'categories:read': 'Read categories',
}

export function isApiScope(value: string): value is ApiScope {
  return (API_SCOPES as readonly string[]).includes(value)
}
