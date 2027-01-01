import type { SerialisedRule } from '@/lib/recurring/view-model'

/** The rules drawn on the Recurring boards, on the day they are drawn. Category ids are their names. */
export const TODAY = '2026-12-29'

const COLORS: Record<string, string> = {
  Transport: '#6FB8FF', Salary: '#3FBF7F', 'Emergency fund': '#3FBF7F', Healthcare: '#7BD3B3', Rent: '#FF6B6B', Groceries: '#FF8A65',
  Subscriptions: '#C58CFF', Shopping: '#E36F8E', Utilities: '#8E97A8', Holiday: '#00CED1', Entertainment: '#A4D453',
}

type Draft = Partial<Omit<SerialisedRule, 'category'>> & { name: string; category: string; amount: number }

export function rule({ category, kind = 'EXPENSE', ...over }: Draft): SerialisedRule {
  const nextDue = over.nextDue ?? '2027-01-10'
  return {
    id: over.name, currency: 'HUF', cycle: 'MONTHLY', cycleInterval: 1, anchorDay: Number(nextDue.slice(8)), kind, categoryId: category,
    installmentPaid: null, installmentTotal: null, installmentEndsOn: null, archived: false, anchorEquivalent: null, hasTransactions: true,
    ...over,
    nextDue,
    category: { id: category, name: category, color: COLORS[category] ?? '#8E97A8', kind },
  }
}

export const boardRules: SerialisedRule[] = [
  rule({ name: 'Budapest bérlet', category: 'Transport', amount: 10_500, nextDue: '2027-01-01' }),
  rule({ name: 'Salary', category: 'Salary', kind: 'INCOME', amount: 800_000, nextDue: '2027-01-02' }),
  rule({ name: 'Emergency fund', category: 'Emergency fund', kind: 'SAVINGS', amount: 100_000, nextDue: '2027-01-02' }),
  rule({ name: 'Gym membership', category: 'Healthcare', amount: 15_000, nextDue: '2027-01-03' }),
  rule({ name: 'Rent', category: 'Rent', amount: 210_000, nextDue: '2027-01-05' }),
  rule({ name: 'Water delivery', category: 'Groceries', amount: 3_900, cycle: 'WEEKLY', cycleInterval: 2, anchorDay: null, nextDue: '2027-01-08' }),
  rule({ name: 'Netflix', category: 'Subscriptions', amount: 4.99, currency: 'EUR', anchorEquivalent: 1_977, nextDue: '2027-01-12' }),
  rule({ name: 'MacBook installment', category: 'Shopping', amount: 38_000, installmentPaid: 6, installmentTotal: 12, nextDue: '2027-01-15' }),
  rule({ name: 'Spotify', category: 'Subscriptions', amount: 3.99, currency: 'EUR', anchorEquivalent: 1_580, nextDue: '2027-01-18' }),
  rule({ name: 'Phone plan', category: 'Utilities', amount: 6_500, nextDue: '2027-01-20' }),
  rule({ name: 'Holiday', category: 'Holiday', kind: 'SAVINGS', amount: 50_000, nextDue: '2027-01-20' }),
  rule({ name: 'Travel insurance', category: 'Transport', amount: 24_000, cycle: 'ANNUAL', nextDue: '2027-03-14' }),
]
