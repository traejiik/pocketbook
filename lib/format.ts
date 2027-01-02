export function fmtHUF(n: number, opts?: { signed?: boolean }): string {
  const sign = opts?.signed && n > 0 ? '+' : '';
  const abs = Math.round(Math.abs(n));
  const formatted = abs.toLocaleString('hu-HU').replace(/ /g, ' ');
  return `${n < 0 ? '−' : sign}${formatted} Ft`;
}

export function fmtCur(n: number, cur: 'HUF' | 'USD' | 'EUR' | 'GBP'): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (cur === 'HUF') return fmtHUF(n);
  if (cur === 'USD') return `${sign}$${abs.toFixed(2)}`;
  if (cur === 'EUR') return `${sign}€${abs.toFixed(2)}`;
  return `${sign}£${abs.toFixed(2)}`;
}

export function fmtAnchor(n: number, anchor: string, opts?: { signed?: boolean }): string {
  if (anchor === 'HUF') return fmtHUF(n, opts)
  return fmtCur(n, anchor as 'USD' | 'EUR' | 'GBP')
}

/** A change: `+` or `−` in front, and nothing in front of zero. */
export function fmtSigned(n: number, anchor: string): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtAnchor(Math.abs(n), anchor)}`;
}

/** What one unit of a currency is worth in the main one. A small rate keeps the digits that matter. */
export function fmtRate(rate: number, anchor: string): string {
  const figure = rate >= 10
    ? rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/,/g, '\u00a0')
    : String(Number(rate.toPrecision(5)));
  const symbol = { USD: '$', EUR: '€', GBP: '£' }[anchor];
  return symbol ? `${symbol}${figure}` : `${figure}\u00a0${anchor === 'HUF' ? 'Ft' : anchor}`;
}

export function fmtDate(iso: string | Date, opts?: { short?: boolean }): string {
  const d = typeof iso === 'string' ? new Date(iso.includes('T') ? iso : iso + 'T00:00') : iso;
  if (opts?.short) return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** `YYYY-MM` for a date, read from its local parts (matches how the month filter is displayed). */
export function monthKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** `YYYY-MM-DD` for a date, read from its local parts. */
export function dayKeyOf(d: Date): string {
  return `${monthKeyOf(d)}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Today as `YYYY-MM-DD` on the viewer's calendar. `toISOString()` would hand back
 * the UTC day, which is still yesterday between local midnight and the UTC
 * rollover — so date defaults built from it landed a day early in positive-offset
 * timezones (e.g. 00:40 in Budapest). Stored days stay UTC-midnight `@db.Date`
 * values; this only picks which calendar day that is.
 */
export function todayIso(): string {
  return dayKeyOf(new Date());
}

/**
 * Today's calendar day encoded the way `@db.Date` stores it: UTC midnight. The day is
 * read from local parts, so on the server it follows the process timezone (`TZ`,
 * documented in the README). With `TZ` unset that is UTC and nothing changes. With
 * `TZ=Europe/Budapest`, the dashboard, renewals and month boundaries roll over at
 * Budapest midnight, matching the client's `todayIso()`, not an hour or two later.
 */
export function civilTodayUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** Step a `YYYY-MM` key by whole months. Rolls the year over in both directions. */
export function shiftMonthKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 1 + delta, 1));
}

export function dayOfWeek(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso.includes('T') ? iso : iso + 'T00:00') : iso;
  return d.toLocaleDateString('en-GB', { weekday: 'short' });
}

/**
 * Short chart label: `142k`, `1.2M`, `850`. Keeps the U+2212 minus, adds `+` on request,
 * and prefixes the symbol for non-HUF anchors (`$1k`); HUF drops the `Ft` because the
 * label sits over a 64px bar.
 */
export function fmtCompact(n: number, anchor: string, opts?: { signed?: boolean }): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : opts?.signed && n > 0 ? '+' : '';
  const symbol = anchor === 'USD' ? '$' : anchor === 'EUR' ? '€' : anchor === 'GBP' ? '£' : '';
  // Thresholds sit at the rounding boundary so 999 700 reads as 1M, not 1000k.
  const body =
    abs >= 999_500
      ? `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
      : abs >= 999.5
        ? `${Math.round(abs / 1000)}k`
        : `${Math.round(abs)}`;
  return `${sign}${symbol}${body}`;
}

/** "1 rule", "8 rules". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
