// Runs in the browser, so only the type comes from `./setup`, which brings Prisma.
import { passwordIssue, passwordMinLength } from './password-policy'
import type { SetupField } from './setup'

export const SETUP_PARTS = ['code', 'you', 'password', 'look'] as const
export type SetupPart = (typeof SETUP_PARTS)[number]
export type SetupValues = Record<SetupField, string>

export interface Missing {
  part: SetupPart
  field: SetupField
  message: string
}

const MISMATCH = 'The passwords don’t match.'

/** Every field in the order of the page, with what to say about it. The server checks them all again. */
const FIELDS: { field: SetupField; part: SetupPart; issue: (values: SetupValues) => string | false | undefined }[] = [
  { field: 'code', part: 'code', issue: (v) => !v.code.trim() && 'Enter your setup code.' },
  { field: 'displayName', part: 'you', issue: (v) => !v.displayName.trim() && 'Enter your name.' },
  { field: 'instanceName', part: 'you', issue: (v) => !v.instanceName.trim() && 'Enter an instance name.' },
  { field: 'email', part: 'you', issue: (v) => !/^\S+@\S+\.\S+$/.test(v.email.trim()) && 'Enter a valid email.' },
  { field: 'password', part: 'password', issue: (v) => passwordIssue(v.password) },
  { field: 'confirmPassword', part: 'password', issue: (v) => v.confirmPassword !== v.password && (v.confirmPassword ? MISMATCH : 'Repeat your password.') },
]

export function partOf(field: SetupField): SetupPart {
  return FIELDS.find((f) => f.field === field)!.part
}

/** The first thing still to fill in or correct, in one part or in all of them. */
export function firstMissing(values: SetupValues, only?: SetupPart): Missing | null {
  for (const { field, part, issue } of FIELDS) {
    if (only && part !== only) continue
    const message = issue(values)
    if (message) return { part, field, message }
  }
  return null
}

/** `codeOk` is the server's word. A look is already chosen, so it is done when picked or when the rest is. */
export function partsDone(values: SetupValues, codeOk: boolean, lookPicked: boolean): Record<SetupPart, boolean> {
  const code = codeOk && !firstMissing(values, 'code')
  const you = !firstMissing(values, 'you')
  const password = !firstMissing(values, 'password')
  return { code, you, password, look: lookPicked || (code && you && password) }
}

/** The line under the two passwords while they are typed. */
export function passwordHint(password: string, repeat: string): string {
  const atLeast = `At least ${passwordMinLength} characters.`
  if (Array.from(password).length < passwordMinLength) return atLeast
  const issue = passwordIssue(password)
  if (issue) return issue
  if (!repeat) return atLeast
  return repeat === password ? 'They match.' : 'The passwords don’t match yet.'
}
