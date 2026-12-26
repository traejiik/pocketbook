// Currencies Pocketbook does not track but can convert on ingest: a payment in
// one of these is booked in the anchor currency with its original kept beside it
// (`Transaction.originalAmount` / `originalCurrency`). Pure, so any side can use it.
//
// Every code here has rates at the FX service. Left out on purpose, so they stay
// refused with an alert: crypto, metals and fund units, and the currencies with
// three decimals (BHD, IQD, JOD, KWD, LYD, OMR, TND), where "12.500" could be
// 12.5 or 12 500 (see `readNumber`).
const CODES = new Set(
  (
    'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BIF BMD BND BOB BRL BSD BTN BWP BYN BZD '
    + 'CAD CDF CHF CLP CNH CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB FJD FKP GEL GGP GHS '
    + 'GIP GMD GNF GTQ GYD HKD HNL HTG IDR ILS IMP INR IRR ISK JEP JMD JPY KES KGS KHR KMF KPW KRW '
    + 'KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN '
    + 'NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP '
    + 'SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH UGX UYU UZS VES VND VUV '
    + 'WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG'
  ).split(' '),
)

/**
 * Symbols and words that name exactly one currency, upper case. "kr" (three
 * countries) and a bare "¥" (yen or yuan) are missing on purpose.
 */
const LABELS: Record<string, string> = {
  LEI: 'RON', LEU: 'RON', ZŁ: 'PLN', KČ: 'CZK', TL: 'TRY', '₺': 'TRY', '₴': 'UAH', '₪': 'ILS',
  '₹': 'INR', '₩': 'KRW', '₫': 'VND', '฿': 'THB', '₱': 'PHP', 'JP¥': 'JPY', 'CN¥': 'CNY',
  A$: 'AUD', AU$: 'AUD', CA$: 'CAD', NZ$: 'NZD', HK$: 'HKD', NT$: 'TWD', R$: 'BRL', MX$: 'MXN', EC$: 'XCD',
}

/** The convertible currency a code or label names, or null. */
export function foreignCurrencyFor(label: string): string | null {
  const key = label.trim().toUpperCase()
  return CODES.has(key) ? key : LABELS[key] ?? null
}

/** What a converted transaction was paid in: a positive amount and its ISO code. */
export type OriginalMoney = { amount: number; currency: string }

/** Row fields to the pair, or null for an ordinary row. */
export function originalOf(row: { originalAmount: unknown; originalCurrency: string | null }): OriginalMoney | null {
  if (row.originalAmount == null || !row.originalCurrency) return null
  return { amount: Number(row.originalAmount), currency: row.originalCurrency }
}

/** "40 RON", "1 234.50 PLN": the code rather than a symbol, so no two currencies read alike. */
export function fmtOriginal({ amount, currency }: OriginalMoney): string {
  const [whole, cents] = Math.abs(amount).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ' ')
  return `${grouped}${cents === '00' ? '' : `.${cents}`} ${currency}`
}

/** The rate a converted row was booked at, with enough digits for small units ("0.0217"). */
export function fmtOriginalRate(booked: number, original: OriginalMoney): string {
  const rate = Math.abs(booked) / original.amount
  return rate >= 1 ? rate.toFixed(2) : String(Number(rate.toPrecision(3)))
}
