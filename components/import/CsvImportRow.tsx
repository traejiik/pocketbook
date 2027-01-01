'use client'

import { Fragment, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { ActionRow } from '@/components/settings/rows'

export type ImportOutcome = { imported: number; skipped: number; errors: string[]; rulesCreated?: number; ruleNotes?: string[] }

interface Props<P> {
  id: string
  title: string
  sub: string
  /** Names the file input for screen readers. */
  fileLabel: string
  /** The columns it reads, shown under the row. */
  hint: ReactNode
  noun: string
  /** Parse + classify on the server; returns a preview or an error message. */
  preview: (form: FormData) => Promise<P | { error: string }>
  /** Render the review sheet for a preview; call `done` after a successful commit. */
  renderReview: (preview: P, props: { open: boolean; onOpenChange: (open: boolean) => void; done: (r: ImportOutcome) => void }) => ReactNode
}

/**
 * One import option in Settings: pick a CSV, preview it on the server, review it
 * in a sheet, then show what was written. Nothing is saved until the sheet's
 * import button is pressed.
 */
export function CsvImportRow<P>({ id, title, sub, fileLabel, hint, noun, preview, renderReview }: Props<P>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'reading' | 'review' | 'done' | 'error'>('idle')
  const [data, setData] = useState<P | null>(null)
  // Bumped per preview so the review sheet remounts: its row choices are seeded
  // from props with useState, which would otherwise keep the previous file's.
  const [previewId, setPreviewId] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setStatus('reading')
    setOutcome(null)
    const form = new FormData()
    form.append('file', file)
    try {
      const result = await preview(form)
      if (result && typeof result === 'object' && 'error' in result) {
        setMessage(result.error)
        setStatus('error')
        return
      }
      setData(result as P)
      setPreviewId((n) => n + 1)
      setStatus('review')
    } catch {
      setMessage('Could not read that file. Please try again.')
      setStatus('error')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div data-row className="space-y-3 border-border/60 pb-3 [[data-row]+&]:border-t">
      <div>
        <ActionRow id={id} label={title} sub={sub} action="Choose file" disabled={status === 'reading'} onPress={() => inputRef.current?.click()} />
        <p className="text-[13px] leading-[18px] text-pretty text-muted-foreground [overflow-wrap:anywhere]">{hint}</p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          tabIndex={-1}
          aria-label={fileLabel}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>

      {status === 'reading' && (
        <div className="h-1.5 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
          <div className="h-full w-1/2 rounded-full bg-primary/45 animate-pulse" />
        </div>
      )}
      {status === 'done' && outcome && (
        <div role="status" className="space-y-2">
          <div className="text-[13.5px] leading-5 text-income">
            <Check className="w-3.5 h-3.5 inline mr-1" />
            <span className="tabular">{outcome.imported}</span> {noun}{outcome.imported === 1 ? '' : 's'} imported
            {outcome.skipped > 0 && <> · <span className="tabular">{outcome.skipped}</span> skipped</>}
            {!!outcome.rulesCreated && (
              <> · <span className="tabular">{outcome.rulesCreated}</span> auto-file rule{outcome.rulesCreated === 1 ? '' : 's'} saved</>
            )}
          </div>
          {!!outcome.ruleNotes?.length && (
            <ul className="text-[13px] leading-[18px] text-muted-foreground space-y-0.5">
              {outcome.ruleNotes.map((note) => <li key={note}>Not remembered: {note}</li>)}
            </ul>
          )}
          {outcome.errors.length > 0 && (
            <details className="text-[13px] leading-[18px] text-muted-foreground">
              <summary className="cursor-pointer text-warning-ink">
                {outcome.errors.length} row{outcome.errors.length !== 1 ? 's' : ''} not imported
              </summary>
              <ul className="mt-2 space-y-1 ml-4 list-disc">
                {outcome.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      {status === 'error' && message && (
        <div role="alert" className="text-[13.5px] leading-5 text-destructive">
          <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />
          {message}
        </div>
      )}

      {data !== null && (
        <Fragment key={previewId}>
          {renderReview(data, {
            open: status === 'review',
            // `data` stays, so the sheet can slide away; the next preview replaces it.
            onOpenChange: (open) => { if (!open) setStatus('idle') },
            done: (r) => { setOutcome(r); setStatus('done'); setData(null) },
          })}
        </Fragment>
      )}
    </div>
  )
}
