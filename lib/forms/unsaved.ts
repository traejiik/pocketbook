/**
 * Whether closing a form would lose something the owner entered.
 *
 * An edit counts any field that differs from what is stored. A new entry has nothing
 * stored, so only the `typed` fields count: a changed type or category on an otherwise
 * empty sheet is one tap to repeat and not worth a question.
 *
 * Fields are compared as text, because an input holds "3" where the record holds 3, and
 * an empty field may be '', null or undefined.
 */
export function hasUnsavedInput<T extends object>(values: T, saved: T | null, typed: readonly (keyof T)[]): boolean {
  const text = (value: unknown) => String(value ?? '').trim()
  if (!saved) return typed.some((key) => text(values[key]) !== '')
  return (Object.keys(saved) as (keyof T)[]).some((key) => text(values[key]) !== text(saved[key]))
}
