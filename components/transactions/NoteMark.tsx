import { StickyNote } from 'lucide-react';

/** The marker a row with a note carries; hovering shows the note itself. */
export function NoteMark({ note }: { note: string }) {
  return (
    <span title={note} className="shrink-0 text-muted-foreground/70">
      <StickyNote className="w-3 h-3" aria-hidden />
    </span>
  );
}
