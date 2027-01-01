// The ledger's search and type filter live in the address and nowhere else, so the
// header, the page and the browser's history always agree.

type Param = 'q' | 'type' | 'month'
type Push = (href: string) => void

// A month that was asked for and is still loading. Until it arrives the address names the
// old one, and changing that address in place would cancel the move.
let move: { href: string; push: Push } | null = null
const monthOf = (href: string) => new URL(href, 'http://localhost').searchParams.get('month')

export function withLedgerParam(href: string, name: Param, value: string | null): string {
  const url = new URL(href, 'http://localhost')
  if (value) url.searchParams.set(name, value)
  else url.searchParams.delete(name)
  return url.pathname + url.search
}

/** Opens another month with the search and type as they are. */
export function goToLedgerMonth(month: string, push: Push): void {
  const href = withLedgerParam(move?.href ?? window.location.href, 'month', month)
  move = { href, push }
  push(href)
}

/** The address has changed: if it now names the month that was loading, the move is over. */
export function settleLedgerMove(): void {
  if (move && monthOf(move.href) === monthOf(window.location.href)) move = null
}

/** The move no longer counts: the reader went Back, or left the page. */
export function dropLedgerMove(): void {
  move = null
}

/**
 * Next keeps `useSearchParams` in step with `replaceState`, and asks the server for nothing.
 * While a month is loading, the filter goes along with it instead.
 */
export function setLedgerParam(name: 'q' | 'type', value: string | null): void {
  if (move) {
    const { push } = move
    move = { href: withLedgerParam(move.href, name, value), push }
    push(move.href)
    return
  }
  window.history.replaceState(null, '', withLedgerParam(window.location.href, name, value))
}
