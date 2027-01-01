import { expect, it } from 'vitest'
import { shortEmail } from '@/lib/owner/email'

it.each([
  ['me@example.com', 'm•••@example.com'],
  ['x@example.com', 'x•••@example.com'],
  ['a.very.long.name@mail.example.com', 'a•••@mail.example.com'],
  ['"odd@name"@example.com', '"•••@example.com'],
  ['éva@example.com', 'é•••@example.com'],
  ['😀smile@example.com', '😀•••@example.com'],
  ['not-an-email', 'n•••'],
])('%s is shown as %s', (email, short) => {
  expect(shortEmail(email)).toBe(short)
})
