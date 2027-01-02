import { X } from 'lucide-react'
import { NoteCard } from '@/components/finance/NoteCard'
import { PageLink } from '@/components/shell/PageLink'
import { dismissOwnerNamesPrompt } from '@/server-actions/owner-names'

const LINK = 'text-foreground underline underline-offset-2'

/** Shown until both names are set, or until it is closed. */
export function NamesNote() {
  return (
    <aside className="calm-card flex items-center gap-2 py-1.5 pl-[18px] pr-1.5 text-[13px] leading-normal text-muted-foreground">
      <p className="min-w-0 flex-1">
        Add your name and a name for this app.{' '}
        <PageLink href="/settings/profile" className={LINK}>Add names</PageLink>
      </p>
      <form action={dismissOwnerNamesPrompt} className="flex">
        <button
          type="submit"
          aria-label="Dismiss"
          className="flex size-11 items-center justify-center rounded-full hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <X className="size-4" />
        </button>
      </form>
    </aside>
  )
}

/** The figures leave out rows with no exchange rate, so they say how many. */
export function UnconvertedNote({ count, anchor }: { count: number; anchor: string }) {
  if (count === 0) return null
  return (
    <NoteCard>
      <span className="font-medium text-foreground">
        {count} transaction{count === 1 ? '' : 's'} in the ledger couldn&apos;t be converted to {anchor}.
      </span>{' '}
      The totals below leave {count === 1 ? 'it' : 'them'} out. Add a rate in{' '}
      <PageLink href="/settings/money" className={LINK}>Settings</PageLink>.
    </NoteCard>
  )
}
