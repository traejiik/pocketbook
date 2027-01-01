import { passwordMinLength } from './password-policy'

export type PasswordStrength = 'too weak' | 'weak' | 'fair' | 'good' | 'strong'

/** A rough word for a new password. Only the length is enforced. */
export function passwordStrength(text: string): PasswordStrength {
  if (text.length < passwordMinLength) return 'too weak'
  const points = [text.length >= 16, /[a-z]/.test(text) && /[A-Z]/.test(text), /\d/.test(text), /[^A-Za-z0-9]/.test(text)]
  return (['weak', 'fair', 'good', 'strong', 'strong'] as const)[points.filter(Boolean).length]
}
