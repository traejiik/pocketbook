import { expect, it } from 'vitest'
import { passwordStrength } from '@/lib/owner/password-strength'

it.each([
  ['Short-1', 'too weak'],
  ['Correct-42!', 'too weak'], // 11 characters
  ['aaaaaaaaaaaa', 'weak'],
  ['aaaaaaaaaaa1', 'fair'],
  ['aaaaaaaaaaaaaaaa1', 'good'],
  ['Correct-horse-42-battery', 'strong'],
])('%s is %s', (text, strength) => expect(passwordStrength(text)).toBe(strength))
