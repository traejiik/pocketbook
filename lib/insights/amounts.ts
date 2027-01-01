// How an amount looks in a text. On its own, because the page marks amounts too and
// must not load the prompts to do it.

/**
 * Digit grouping as a model may write it: the ledger's own space, a comma, or the
 * no-break spaces a locale formatter would produce. A grouped run must be followed
 * by exactly three digits per group, so "2026 2 203 Ft" reads as "2 203 Ft".
 */
const GROUPED = String.raw`\d{1,3}(?:[   ,]\d{3})+|\d+`

/**
 * An amount with the symbol after it — "150 000 Ft", "89,897 Ft", "2203 Ft". The
 * lookbehind keeps a match from starting in the middle of a longer number or a
 * decimal; a leading minus sign is allowed and ignored.
 */
export const SUFFIXED_AMOUNT = new RegExp(String.raw`(?<![\d.,])(${GROUPED})(\.\d+)?\s?Ft\b`, 'g')

/** An amount with the symbol before it, the way USD, EUR and GBP are formatted. */
export const PREFIXED_AMOUNT = new RegExp(String.raw`[$€£]\s?(${GROUPED})(\.\d+)?`, 'g')
