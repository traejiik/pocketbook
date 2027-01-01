/**
 * An email as the sign-in page shows it to anyone who opens it: the first letter and the
 * domain. Always three dots, so they do not say how long the name is.
 */
export function shortEmail(email: string): string {
  const at = email.lastIndexOf('@')
  const [first = ''] = Array.from(email)
  return `${first}•••${at < 0 ? '' : email.slice(at)}`
}
