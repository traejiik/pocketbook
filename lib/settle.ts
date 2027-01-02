/**
 * The answer of a write, with a lost connection as an error to show. Without this the
 * rejection reaches React, which replaces the page and loses what was typed. `failed` tells
 * it from an error the action itself answered with.
 */
export async function settle<T>(write: Promise<T>): Promise<T | { error: string; failed: true }> {
  try {
    return await write;
  } catch (err) {
    // Next.js puts a digest on what the server threw. Without one, nothing answered.
    const answered = typeof err === 'object' && err !== null && 'digest' in err;
    return { failed: true, error: answered ? 'Something went wrong. Try again.' : 'Could not reach Pocketbook. Try again.' };
  }
}
