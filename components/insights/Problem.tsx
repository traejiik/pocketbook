import { NoteCard } from '@/components/finance/NoteCard'
import { PageLink } from '@/components/shell/PageLink'
import { Button, buttonVariants } from '@/components/ui/button'
import type { WritingProblem } from '@/lib/hooks/use-insight-stream'

const WORDS: Record<WritingProblem, string> = {
  ollama: "Ollama didn't answer. Your notes are unchanged.",
  unreachable: "The note couldn't be started. Your notes are unchanged.",
  dropped: 'The connection dropped, but the note is still being written.',
}

/** Above the cards when a note could not be written, or not followed to its end. */
export function Problem({ kind, onLook }: { kind: WritingProblem; onLook: () => void }) {
  return (
    <div role="alert" className="mb-2.5 md:mb-3">
      <NoteCard
        actions={kind === 'ollama'
          ? <PageLink href="/settings/insights" className={buttonVariants({ variant: 'secondary' })}>Insights settings</PageLink>
          : kind === 'dropped' && <Button variant="secondary" onClick={onLook}>Look again</Button>}
      >
        {WORDS[kind]}
      </NoteCard>
    </div>
  )
}
