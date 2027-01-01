type Candidate = { id: string; name: string; kind: string }

const NAMES = new Set(['sub', 'subs', 'subscription', 'subscriptions'])

/**
 * The category whose rules Recurring groups as subscriptions: the saved one, or one
 * found by name. Null means nobody has said, so the page asks. With two that match,
 * the one with more rules wins, then the first by name.
 */
export function resolveSubscriptions<T extends Candidate>(
  savedId: string | null,
  categories: T[],
  ruleCounts?: ReadonlyMap<string, number>,
): T | null {
  const expenses = categories.filter((c) => c.kind === 'EXPENSE')
  const saved = expenses.find((c) => c.id === savedId)
  if (saved) return saved
  const rules = (c: T) => ruleCounts?.get(c.id) ?? 0
  return expenses
    .filter((c) => NAMES.has(c.name.trim().toLowerCase()))
    .sort((a, b) => rules(b) - rules(a) || a.name.localeCompare(b.name))[0] ?? null
}
