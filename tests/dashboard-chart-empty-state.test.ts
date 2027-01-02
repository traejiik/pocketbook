import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'

// The month on the dashboard is a client island rendered from server data, so these pin
// the contract in source: what the page hands over, and what an empty month still shows.
const source = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8')

describe('dashboard: every month at once, and an empty one', () => {
  const page = source('app/(app)/dashboard/page.tsx')
  const spending = source('components/dashboard/SpendingBreakdown.tsx')
  const bars = source('components/dashboard/MonthBars.tsx')

  test('the page hands over seven months, so the oldest shown has one to compare with', () => {
    expect(page).toContain('getDashboardMonths(7)')
    expect(page).toContain('months={months}')
  })

  test('choosing a month asks the server for nothing', () => {
    const months = source('components/dashboard/DashboardMonths.tsx')
    expect(months).toContain("'use client'")
    expect(months).not.toMatch(/fetch\(|useRouter|server-actions|useSearchParams/)
  })

  test('an empty month keeps its card, says so and offers to add an expense', () => {
    expect(spending).toContain('No expenses in {name}{past')
    expect(spending).toContain("openNewOfType('EXPENSE')")
    expect(source('components/dashboard/DashboardSection.tsx')).toContain('min-h-[168px]')
  })

  test('a month without rows draws no bars but can still be chosen', () => {
    expect(bars).toContain('(v > 0 ? Math.max(LEAST, v * perUnit) : 0)')
    expect(bars).not.toContain('disabled')
  })
})
