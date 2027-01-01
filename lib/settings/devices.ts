import { API_SCOPES, type ApiScope } from '@/lib/api/scopes'

const DOES: Record<ApiScope, string> = {
  'transactions:create': 'logs payments',
  'categories:read': 'reads categories',
}

/** 'Logs payments, reads categories' */
export function devicePowers(scopes: string[]): string {
  const text = API_SCOPES.filter((s) => scopes.includes(s)).map((s) => DOES[s]).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
