import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { firstMissing, partOf, partsDone, passwordHint, type SetupValues } from '@/lib/owner/setup-parts'

const empty: SetupValues = { code: '', displayName: '', instanceName: '', email: '', password: '', confirmPassword: '' }
const full: SetupValues = {
  code: 'c'.repeat(43), displayName: 'Tida', instanceName: 'Ledger', email: 'me@example.com', password: 'a long password', confirmPassword: 'a long password',
}

describe('what is missing', () => {
  it('is asked for in the order of the page', () => {
    expect(firstMissing(empty)).toEqual({ part: 'code', field: 'code', message: 'Enter your setup code.' })
    expect(firstMissing(empty, 'you')).toEqual({ part: 'you', field: 'displayName', message: 'Enter your name.' })
    expect(firstMissing(empty, 'password')?.message).toBe('Password must be at least 12 characters.')
    expect(firstMissing(empty, 'look')).toBeNull()
    expect(firstMissing(full)).toBeNull()
  })

  it.each([
    [{ instanceName: '  ' }, 'you', 'instanceName', 'Enter an instance name.'],
    [{ email: '' }, 'you', 'email', 'Enter a valid email.'],
    [{ email: 'me@' }, 'you', 'email', 'Enter a valid email.'],
    [{ email: 'me@example' }, 'you', 'email', 'Enter a valid email.'],
    [{ confirmPassword: '' }, 'password', 'confirmPassword', 'Repeat your password.'],
    [{ confirmPassword: 'other' }, 'password', 'confirmPassword', 'The passwords don’t match.'],
  ] as const)('%o', (change, part, field, message) => {
    expect(firstMissing({ ...full, ...change })).toEqual({ part, field, message })
  })

  it('knows which part a field is in', () => {
    expect((Object.keys(full) as (keyof SetupValues)[]).map(partOf)).toEqual(['code', 'you', 'you', 'you', 'password', 'password'])
  })
})

describe('what is done', () => {
  it('a code counts only once the server has said yes', () => {
    expect(partsDone(full, false, false)).toEqual({ code: false, you: true, password: true, look: false })
    expect(partsDone(full, true, false)).toEqual({ code: true, you: true, password: true, look: true })
  })

  it('the look is done when picked, or when the rest is', () => {
    expect(partsDone(empty, false, true).look).toBe(true)
    expect(partsDone(empty, false, false).look).toBe(false)
  })
})

it.each([
  ['', '', 'At least 12 characters.'],
  ['short', '', 'At least 12 characters.'],
  ['short', 'short', 'At least 12 characters.'],
  ['a long password', '', 'At least 12 characters.'],
  ['a long password', 'a long', 'The passwords don’t match yet.'],
  ['a long password', 'a long password', 'They match.'],
  ['é'.repeat(40), '', 'Password must be at most 72 bytes in UTF-8.'],
])('the hint under the passwords: %s / %s', (password, repeat, hint) => {
  expect(passwordHint(password, repeat)).toBe(hint)
})

it('brings neither Prisma nor zod to the browser', () => {
  expect(readFileSync('lib/owner/setup-parts.ts', 'utf8')).not.toMatch(/from 'zod'|@prisma|import \{[^}]*\} from '\.\/setup'/)
})
