import { PREFIXED_AMOUNT, SUFFIXED_AMOUNT } from './amounts'
import { ALREADY_READ_HEADING, PRIOR_OPENINGS_HEADING } from './prompt'

/** A percentage — "121%", "8.5 %". */
const PERCENTAGE = /(?<![\d.,])(\d+(?:\.\d+)?)\s?%/g

type Figure = { key: string; text: string }

/**
 * Every amount and percentage in a text, keyed by kind and absolute value so that
 * "2 203 Ft", "2203 Ft", "2,203 Ft" and "−2203 Ft" are the same figure. Whether a
 * figure is *formatted* correctly is `finaliseNote`'s other job; this one only asks
 * whether it exists.
 */
function figuresIn(text: string): Figure[] {
  const figures: Figure[] = []
  const amount = (whole: string, fraction = '') =>
    Math.abs(Number(whole.replace(/[   ,]/g, '') + fraction))

  for (const m of text.matchAll(SUFFIXED_AMOUNT)) {
    figures.push({ key: `amount:${amount(m[1], m[2])}`, text: m[0] })
  }
  for (const m of text.matchAll(PREFIXED_AMOUNT)) {
    figures.push({ key: `amount:${amount(m[1], m[2])}`, text: m[0] })
  }
  for (const m of text.matchAll(PERCENTAGE)) {
    figures.push({ key: `percent:${Number(m[1])}`, text: m[0] })
  }
  return figures
}

/**
 * The prompt without the model's own earlier words: recent note openings, and the
 * cards before this one. They are not ledger data — and some of their figures were
 * invented when they were written, so accepting them here would launder one mistake
 * into the next text. Each block runs from its heading to the next blank line.
 */
function dataOf(prompt: string): string {
  return [PRIOR_OPENINGS_HEADING, ALREADY_READ_HEADING].reduce((text, heading) => {
    const start = text.indexOf(heading)
    if (start === -1) return text
    const end = text.indexOf('\n\n', start)
    return text.slice(0, start) + (end === -1 ? '' : text.slice(end))
  }, prompt)
}

/**
 * The amounts and percentages a note states that appear nowhere in the data it was
 * given, as written in the note and without repeats.
 *
 * Nearly every serious error in the notes read by hand was one of these — a total
 * nobody computed ("24 742 Ft remaining"), a share the prompt never gave ("1.7% of
 * your income"), a history that does not exist ("40 000 Ft in July"). The prompt
 * forbids all of them and a small model writes them anyway, so they have to be
 * caught after the fact. Only the user prompt counts as data: the system prompt's
 * worked examples ("150 000 Ft", "24%") are illustrations, and a note that quotes
 * them has invented a figure.
 *
 * Dates, day counts and transaction counts are deliberately not checked. They carry
 * no currency or percent sign, so telling "22 days" from "22 January" or "2026"
 * would mean guessing, and the errors that mattered were never among them.
 */
export function findInventedFigures(note: string, prompt: string): string[] {
  const data = dataOf(prompt)
  const known = new Set(figuresIn(data).map((f) => f.key))
  // "Nothing in it last month" is fairly said as "0 Ft".
  if (/\bnothing in\b|: nothing\b/.test(data)) known.add('amount:0')
  const invented = new Map<string, string>()
  for (const f of figuresIn(note)) {
    if (!known.has(f.key) && !invented.has(f.key)) invented.set(f.key, f.text.trim())
  }
  return [...invented.values()]
}
