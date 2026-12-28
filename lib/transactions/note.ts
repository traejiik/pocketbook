import * as z from 'zod'

/** Long enough for a short breakdown, short enough to stay a note. */
export const NOTE_MAX = 500

/**
 * A transaction's optional note, shared by the sheet's Server Action and the CSV
 * importer. Blank means no note, so it is stored as null rather than ''. Line
 * breaks are kept, as `\n`: a CSV edited on Windows carries `\r\n`.
 */
export const noteSchema = z
  .string()
  .transform((value) => value.replace(/\r\n?/g, '\n').trim())
  .pipe(z.string().max(NOTE_MAX, `Note is longer than ${NOTE_MAX} characters`))
  .transform((value) => value || null)
