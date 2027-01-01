// The ledger's search and type filter live in the address and nowhere else, so the
// header, the page and the browser's history always agree.

export function withLedgerParam(href: string, name: 'q' | 'type', value: string | null): string {
  const url = new URL(href, 'http://localhost')
  if (value) url.searchParams.set(name, value)
  else url.searchParams.delete(name)
  return url.pathname + url.search
}

/** Next keeps `useSearchParams` in step with `replaceState`, and asks the server for nothing. */
export function setLedgerParam(name: 'q' | 'type', value: string | null): void {
  window.history.replaceState(null, '', withLedgerParam(window.location.href, name, value))
}
