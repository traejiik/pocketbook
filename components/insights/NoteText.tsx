import { colorOf, markText } from '@/lib/insights/view'
import type { InsightFacts } from '@/lib/insights/facts'

/** One text, with its amounts in bold and the categories it is about underlined in their colour. */
export function NoteText({ text, facts, colors }: { text: string; facts: InsightFacts | null; colors: Record<string, string> }) {
  return markText(text, facts).map((piece, i) => {
    if (piece.category) {
      return <span key={i} className="border-b-2 font-semibold" style={{ borderColor: colorOf(colors, piece.category) }}>{piece.text}</span>
    }
    return piece.bold ? <span key={i} className="tabular font-semibold whitespace-nowrap">{piece.text}</span> : piece.text
  })
}
