// Merchant normalisation: turns a noisy description into a stable key that
// category rules and history can compare. Bank, card and wallet strings wrap the
// merchant in card masks, processor prefixes, references and place names:
//
//   "VISA 1234 LIDL MAGYARORSZAG BP"  → "lidl"
//   "SPOTIFY P2A9F3C1"                → "spotify"
//   "SQ *BLUE BIRD CAFE"              → "blue bird cafe"
//
// Pure and shared by the server (import, rules) and the browser (the transaction
// sheet), so both always agree on what a description's merchant is. The word
// lists are data: extend them when a new bank format shows up, and add the
// string to the fixture table in tests/merchant.test.ts.

/** Processors that put the real merchant *after* a `*`: "SQ *CAFE", "PAYPAL *NETFLIX". */
const STAR_PROCESSORS = ['sq', 'paypal', 'pp', 'sumup', 'zettle', 'izettle', 'stripe', 'google', 'apple', 'revolut']

/** Leading words that describe the payment, not the merchant. */
const LEADING_NOISE = new Set([
  'visa', 'mastercard', 'maestro', 'mc', 'amex', 'pos', 'card', 'contactless', 'debit', 'credit',
  'kartyas', 'kartya', 'vasarlas', 'kartyatranzakcio', 'tranzakcio', 'purchase',
])

/** Two-word leading phrases, matched before single words. */
const LEADING_PHRASES = ['apple pay', 'google pay', 'samsung pay']

/** Trailing words that are places, company forms or domain endings. */
const TRAILING_NOISE = new Set([
  'budapest', 'bp', 'hu', 'hun', 'hungary', 'magyarorszag', 'debrecen', 'szeged', 'gyor', 'pecs',
  'kft', 'zrt', 'nyrt', 'bt', 'ltd', 'gmbh', 'inc', 'llc',
  'com', 'net', 'org', 'io', 'eu', 'co', 'uk',
])

const CARD_MASK = /^(x{2,}|\*{2,})?\d{4}$/

/** Lowercase, fold accents (Hungarian ő/ű included), keep letters, digits and `*`. */
function fold(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** "SQ *CAFE" → "cafe"; "WOLT*BUDAPEST" → "wolt"; masks like "**1234" are not a split. */
function pickStarSide(text: string): string {
  const unmasked = text.replace(/\*{2,}\d{4}/g, ' ')
  const star = unmasked.indexOf('*')
  if (star < 0) return unmasked
  const left = unmasked.slice(0, star).trim()
  const right = unmasked.slice(star + 1).replace(/\*/g, ' ').trim()
  if (!left) return right
  if (!right) return left
  const leftWords = left.split(/[^a-z0-9]+/).filter(Boolean)
  return STAR_PROCESSORS.includes(leftWords.at(-1) ?? '') ? right : left
}

function isReference(token: string): boolean {
  return /^\d+$/.test(token) || (token.length >= 6 && /\d/.test(token) && /[a-z]/.test(token))
}

/**
 * The merchant key for a description, or `''` when nothing identifying is left
 * (for example "VISA 1234"). Never throws.
 */
export function normaliseMerchant(raw: string): string {
  const tokens = pickStarSide(fold(raw)).split(/[^a-z0-9]+/).filter(Boolean)

  // Leading noise can consume everything: a description that is only a card
  // mask carries no merchant at all.
  let start = 0
  while (start < tokens.length) {
    const pair = `${tokens[start]} ${tokens[start + 1] ?? ''}`
    if (LEADING_PHRASES.includes(pair)) start += 2
    else if (LEADING_NOISE.has(tokens[start]) || CARD_MASK.test(tokens[start])) start += 1
    else break
  }

  // Trailing noise never takes the last word: "BP" alone is the fuel station.
  let end = tokens.length
  while (end - start > 1) {
    const token = tokens[end - 1]
    if (TRAILING_NOISE.has(token) || isReference(token) || token.length === 1) end -= 1
    else break
  }

  return tokens.slice(start, end).join(' ')
}
