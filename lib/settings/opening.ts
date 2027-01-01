/** What you had on the first day of `month` (`YYYY-MM`). */
export type OpeningBalance = { amount: number; currency: string; month: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2026-07' → 'July 2026' */
export const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
