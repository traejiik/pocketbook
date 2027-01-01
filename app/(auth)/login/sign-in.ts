import { getProviders, signIn } from 'next-auth/react'

/** Sign in with a password. Gives back what to say when it did not work, or null. */
export async function trySignIn(password: string): Promise<string | null> {
  const failed = 'Could not sign in. Try again.'
  try {
    // `signIn` asks this first too, but when it gets no answer it leaves the page for an
    // error page of its own, with what was typed lost.
    if (!(await getProviders())) return failed
    const result = await signIn('credentials', { password, redirect: false })
    if (!result) return failed
    // Any other error is the server failing, not the password being wrong.
    if (result.error) return result.error === 'CredentialsSignin' ? 'That password is incorrect.' : failed
    return null
  } catch {
    return failed
  }
}
