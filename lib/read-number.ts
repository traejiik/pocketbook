// Kept apart from money-parse, which reaches the database through lib/fx, so the
// transaction sheet can use it in the browser.

/**
 * Decide which separator is the decimal one. With both `.` and `,` the last is.
 * With one kind repeated it groups thousands. A single separator followed by
 * exactly three digits groups thousands in every currency (none of HUF, EUR,
 * USD or GBP has three decimal places); anything else is the decimal point.
 */
export function readNumber(digits: string): number | null {
  const lastDot = digits.lastIndexOf('.')
  const lastComma = digits.lastIndexOf(',')
  let normalised: string
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ','
    const group = decimal === '.' ? ',' : '.'
    normalised = digits.split(group).join('').replace(decimal, '.')
  } else if (lastDot >= 0 || lastComma >= 0) {
    const separator = lastDot >= 0 ? '.' : ','
    const parts = digits.split(separator)
    const thousands = parts.length > 2 || parts[1].length === 3
    normalised = thousands ? parts.join('') : parts.join('.')
  } else {
    normalised = digits
  }
  const value = Number(normalised)
  return Number.isFinite(value) ? value : null
}
