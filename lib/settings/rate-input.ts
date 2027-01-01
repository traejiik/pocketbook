/** A rate as typed, or null. Unlike an amount, "0.002" is two thousandths and never 2. */
export function parseRate(text: string): number | null {
  const clean = text.replace(/\s/g, '').replace(',', '.')
  const rate = /^\d*\.?\d+$/.test(clean) ? Number(clean) : 0
  return rate > 0 ? rate : null
}
