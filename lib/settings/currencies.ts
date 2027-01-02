/** The currencies every total can be in, as Settings names them. */
export const MAIN_CURRENCIES = [
  { code: 'HUF', name: 'Hungarian forint', plural: 'forints' },
  { code: 'EUR', name: 'Euro', plural: 'euros' },
  { code: 'USD', name: 'US dollar', plural: 'dollars' },
  { code: 'GBP', name: 'British pound', plural: 'pounds' },
] as const

export type CommonCurrency = { code: string; name: string }

/** Offered on "Add a currency", in this order. The European Central Bank publishes a rate for each. */
const COMMON: CommonCurrency[] = [
  ...MAIN_CURRENCIES.map(({ code, name }) => ({ code, name })),
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'PLN', name: 'Polish złoty' },
  { code: 'CZK', name: 'Czech koruna' },
  { code: 'RON', name: 'Romanian leu' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'TRY', name: 'Turkish lira' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'JPY', name: 'Japanese yen' },
]

const OFFERED = 6

/** The first few that are not in use yet. */
export function currenciesToOffer(inUse: string[]): CommonCurrency[] {
  return COMMON.filter((c) => !inUse.includes(c.code)).slice(0, OFFERED)
}
