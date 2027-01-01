import { describe, expect, it } from 'vitest'
import type { InsightSnapshot } from '@/lib/insights/data'
import { findInventedFigures } from '@/lib/insights/figures'
import { ALREADY_READ_HEADING, buildRequests, CARD_SYSTEM_PROMPT, INSIGHT_SYSTEM_PROMPT, PRIOR_OPENINGS_HEADING } from '@/lib/insights/prompt'
import { pickStory, RENEWAL_WINDOW_DAYS, smallMoves } from '@/lib/insights/story'
import { august, cat, january } from './fixtures/insight-august-2026'

type Detail = InsightSnapshot['categoryDetail'][number]

/** August with some categories and their details replaced. */
function withCategories(
  categories: InsightSnapshot['categories'],
  over: Partial<InsightSnapshot> = {},
): InsightSnapshot {
  return { ...august, categories, ...over }
}

function detail(category: string, amount: number, over: Partial<Detail['largest']> = {}, count = 5): Detail {
  return {
    category,
    count,
    largest: { description: `${category} purchase`, amount, date: '2026-08-12T00:00:00.000Z', recurring: false, ...over },
  }
}

describe('pickStory', () => {
  describe('the August 2026 ledger', () => {
    const story = pickStory(august)!

    // No model reading the full prompt found this: they chased Fitness's 2385%.
    it('headlines the largest move by amount, not by percentage', () => {
      expect(story.headline?.name).toBe('Other Expense')
      expect(story.headline?.change).toBe(112_771)
    })

    it('sees that one purchase explains most of it', () => {
      expect(story.headline?.explainedBy).toBe('one-purchase')
      expect(story.headline?.largest?.description).toBe('AirPods Pro 3')
    })

    it('keeps the second largest move as the supporting line', () => {
      expect(story.also?.name).toBe('Food & Groceries')
      expect(story.also?.change).toBe(47_218)
    })

    it('recommends leaving the one-off alone, with its figure', () => {
      expect(story.action).toEqual({ kind: 'leave-alone', description: 'AirPods Pro 3', amount: 89_897 })
    })
  })

  describe('what explains a rise', () => {
    it('calls a recurring charge a commitment, not a one-off to leave alone', () => {
      const s = {
        ...august,
        categoryDetail: [detail('Other Expense', 89_897, { description: 'New lease', recurring: true })],
      }
      const story = pickStory(s)!
      expect(story.headline?.explainedBy).toBe('recurring-charge')
      expect(story.action.kind).not.toBe('leave-alone')
    })

    it('calls a rise with no dominant expense a spread', () => {
      const s = { ...august, categoryDetail: [detail('Other Expense', 20_000, {}, 11)] }
      expect(pickStory(s)!.headline?.explainedBy).toBe('many')
    })

    it('says nothing about a fall', () => {
      const s = withCategories([cat('Housing', 50_000, 150_000)], {
        categoryDetail: [detail('Housing', 50_000)],
      })
      const story = pickStory(s)!
      expect(story.headline?.change).toBe(-100_000)
      expect(story.headline?.explainedBy).toBeNull()
    })
  })

  describe('the action', () => {
    // Food & Groceries becomes the headline once Other Expense is flat; its
    // largest expense (Spar, 22 201 Ft) is under half the 47 218 Ft rise.
    const foodMonth = (upcoming: InsightSnapshot['upcoming']) =>
      withCategories(
        august.categories.map((c) => (c.name === 'Other Expense' ? { ...c, prevValue: c.value } : c)),
        { upcoming },
      )

    it('watches a spread-out rise when nothing in it can be cancelled', () => {
      expect(pickStory(foodMonth([]))!.action).toEqual({
        kind: 'watch',
        categoryId: 'Food & Groceries',
        category: 'Food & Groceries',
        value: 86_165,
        prevValue: 38_947,
      })
    })

    it('prefers a renewal in that category due soon', () => {
      const story = pickStory(
        foodMonth([{ name: 'Grocery box', category: 'Food & Groceries', daysAway: 6, dueOn: '2026-09-06', amount: 12_990 }]),
      )!
      expect(story.action).toEqual({ kind: 'renewal', name: 'Grocery box', amount: 12_990, dueOn: '2026-09-06' })
    })

    it('ignores renewals beyond the window, without an amount, or in other categories', () => {
      const story = pickStory(
        foodMonth([
          { name: 'Later box', category: 'Food & Groceries', daysAway: RENEWAL_WINDOW_DAYS + 1, dueOn: '2026-09-15', amount: 9_000 },
          { name: 'No rate', category: 'Food & Groceries', daysAway: 3, dueOn: '2026-09-03', amount: null },
          { name: 'Rent', category: 'Housing', daysAway: 2, dueOn: '2026-09-02', amount: 150_000 },
        ]),
      )!
      expect(story.action.kind).toBe('watch')
    })

    // The loophole the fixed prompt opened: two of three notes recommended paying
    // the rent. Rent is only in scope when Housing is the story.
    it('never recommends a bill from a category that did not move', () => {
      const story = pickStory({
        ...august,
        upcoming: [{ name: 'Rent', category: 'Housing', daysAway: 2, dueOn: '2026-09-02', amount: 150_000 }],
      })!
      expect(JSON.stringify(story.action)).not.toContain('Rent')
    })
  })

  describe('ranking', () => {
    const mixed = [
      cat('Travel', 20_000, 120_000),
      cat('Groceries', 90_000, 50_000),
    ]

    it('lets a steady month headline a fall', () => {
      const story = pickStory(withCategories(mixed, { verdict: 'steady' }))!
      expect(story.headline?.name).toBe('Travel')
    })

    it('counts only rises in a deficit month — they are what spent the money', () => {
      const story = pickStory(withCategories(mixed, { verdict: 'deficit' }))!
      expect(story.headline?.name).toBe('Groceries')
    })

    it('finds nothing to headline when no move clears the floor', () => {
      const flat = august.categories.map((c) => ({ ...c, prevValue: c.value - 1_000 }))
      const story = pickStory(withCategories(flat))!
      expect(story.headline).toBeNull()
      expect(story.action).toEqual({ kind: 'no-change', categoryId: 'Housing', category: 'Housing', value: 150_000 })
    })
  })

  describe('before the month is over', () => {
    const part = (categories: InsightSnapshot['categories'], counts: Record<string, number>) => ({
      ...january,
      categories,
      categoryDetail: Object.entries(counts).map(([name, count]) => detail(name, 20_000, {}, count)),
    })

    it('a bill paid early or late is not the story', () => {
      const groceries = cat('Groceries', 60_000, 30_000)
      const early = cat('Housing', 210_000, null, { prevCount: 0, prevMonthCount: 1 })
      expect(pickStory(part([early, groceries], { Housing: 1, Groceries: 5 }))?.headline?.name).toBe('Groceries')
      const late = cat('Housing', 0, 210_000, { prevCount: 1, prevMonthCount: 1 })
      expect(pickStory(part([late, groceries], { Groceries: 5 }))?.headline?.name).toBe('Groceries')
    })

    it('nor is it one of the small changes', () => {
      const early = cat('Housing', 210_000, null, { prevCount: 0, prevMonthCount: 1 })
      expect(smallMoves(part([early, cat('Groceries', 30_100, 30_000)], { Housing: 1, Groceries: 5 })).map((m) => m.name)).toEqual(['Groceries'])
    })

    it('a first purchase is', () => {
      const s = part([cat('Travel', 90_000, null)], { Travel: 1 })
      expect(pickStory(s)?.headline?.name).toBe('Travel')
    })

    it('a whole month still counts a bill that changed', () => {
      const s = withCategories([cat('Housing', 210_000, 150_000, { prevCount: 1, prevMonthCount: 1 })], { categoryDetail: [detail('Housing', 210_000, { recurring: true }, 1)] })
      expect(pickStory(s)?.headline?.name).toBe('Housing')
    })
  })

  it('can pick a category that fell to nothing, and then advises no change', () => {
    const s = withCategories([cat('Housing', 150_000, 150_000), cat('Travel', 0, 50_000)])
    const story = pickStory(s)!
    expect(story.headline).toMatchObject({ name: 'Travel', value: 0, change: -50_000, largest: null })
    expect(story.action).toMatchObject({ kind: 'no-change', category: 'Housing', value: 150_000 })
  })

  it('has no story for a sparse month or one with nothing to compare against', () => {
    expect(pickStory({ ...august, verdict: 'sparse' })).toBeNull()
    expect(pickStory({ ...august, prev: null })).toBeNull()
  })
})

/** The three requests, as if the first two cards came back as "One." and "Two.". */
function cards(s: InsightSnapshot): [string, string, string] {
  const { requests } = buildRequests(s, pickStory(s))
  expect(requests).toHaveLength(3)
  return [requests[0]([]), requests[1](['One.']), requests[2](['One.', 'Two.'])]
}

const quietAugust = { ...august, categories: august.categories.map((c) => ({ ...c, prevValue: c.value - 1_000 })) }

describe('one request per card', () => {
  const [moved, behind, advice] = cards(august)

  it('gives each card only its own block', () => {
    const blocks = ['WHAT MOVED', 'BEHIND IT', 'WHAT TO RECOMMEND']
    cards(august).forEach((prompt, i) => blocks.forEach((b, j) => expect(prompt.includes(`${b}\n`)).toBe(i === j)))
  })

  it('asks only the third for advice', () => {
    expect(buildRequests(august, pickStory(august)).system).toBe(CARD_SYSTEM_PROMPT)
    expect(CARD_SYSTEM_PROMPT).not.toMatch(/recommend/i)
    expect(CARD_SYSTEM_PROMPT).toContain('One plain prose paragraph')
    expect(moved).toContain('do not recommend anything')
    expect(behind).toContain('do not recommend anything')
    expect(advice).toContain('Make this one recommendation')
  })

  it('shares the rules on amounts with the plain note, word for word', () => {
    const rules = INSIGHT_SYSTEM_PROMPT.slice(INSIGHT_SYSTEM_PROMPT.indexOf('NEVER OPEN WITH'), INSIGHT_SYSTEM_PROMPT.indexOf('EVERY PARAGRAPH'))
    expect(rules).toContain('Copy it character for character.')
    expect(CARD_SYSTEM_PROMPT).toContain(rules)
  })

  it('shows a card what came before it', () => {
    expect(moved).not.toContain(ALREADY_READ_HEADING)
    expect(behind).toContain('"One."')
    expect(behind).not.toContain('"Two."')
    expect(advice).toContain('"One."')
    expect(advice).toContain('"Two."')
  })

  it('does not count figures from the card before as data', () => {
    const { requests } = buildRequests(august, pickStory(august))
    expect(findInventedFigures('It was 999 Ft.', requests[1](['It was 999 Ft.']))).toEqual(['999 Ft'])
  })

  it('accepts each card its own figures and no others', () => {
    expect(findInventedFigures('Other Expense rose 112 771 Ft to 120 734 Ft.', moved)).toEqual([])
    expect(findInventedFigures('The AirPods Pro 3 were 89 897 Ft; Food & Groceries was up 47 218 Ft.', behind)).toEqual([])
    expect(findInventedFigures('The AirPods Pro 3 were 89 897 Ft.', moved)).toEqual(['89 897 Ft'])
    expect(findInventedFigures('Fitness reached 29 570 Ft.', cards(august).join('\n'))).toEqual(['29 570 Ft'])
  })

  it('warns only the first card off earlier openings', () => {
    expect(moved).toContain(PRIOR_OPENINGS_HEADING)
    expect(behind + advice).not.toContain(PRIOR_OPENINGS_HEADING)
    expect(buildRequests(august, pickStory(august), { priorOpenings: false }).requests[0]([])).not.toContain(PRIOR_OPENINGS_HEADING)
  })

  it('is one request with the full prompt when there is no story', () => {
    const { system, requests } = buildRequests({ ...august, verdict: 'sparse' }, null)
    expect(requests).toHaveLength(1)
    expect(system).toContain('THE LAST PARAGRAPH IS AN ACTION')
    expect(requests[0]([])).toContain('There is very little data for this month')
  })

  // Two of three probe notes opened "The story of August 2026…" under headings
  // named THE STORY and THE ACTION.
  it('never names what it is writing', () => {
    for (const prompt of [...cards(august), ...cards(january), CARD_SYSTEM_PROMPT]) {
      expect(prompt).not.toMatch(/\b(?:story|action|cards?)\b/i)
    }
    expect(moved).toContain('The capitalised headings are labels for you: do not repeat them or refer to them.')
  })

  it('forbids causes and derived figures', () => {
    expect(behind).toContain('offer no cause of your own')
    for (const prompt of cards(august)) expect(prompt).toContain('none worked out from them')
  })
})

describe('the month\'s last note', () => {
  const [moved, behind, advice] = cards(august)

  it('says what moved, what was behind it and what to do', () => {
    expect(moved).toContain('Part of a note for August 2026.')
    expect(moved).toContain('Other Expense: 120 734 Ft, up 112 771 Ft (1416%) from 7963 Ft last month.')
    expect(behind).toContain('Most of the rise in Other Expense was one purchase: AirPods Pro 3, 89 897 Ft on 22 August. It was not a recurring charge.')
    expect(behind).toContain('Also: Food & Groceries: 86 165 Ft, up 47 218 Ft (121%) from 38 947 Ft last month.')
    expect(behind).toContain('Start with the largest expense in Other Expense, giving it only its own amount, then go on to the other change.')
    expect(behind).toContain('The reader already knows what Other Expense came to and how that compares, so say neither again.')
    expect(advice).toContain('There is nothing to cancel or change: AirPods Pro 3 (89 897 Ft) was a single purchase, not a recurring cost.')
  })

  it('states the direction, with only the figures a steady frame needs', () => {
    expect(moved).toContain('Income: 585 140 Ft')
    expect(moved).toContain('Expenses: 468 482 Ft')
    expect(moved).toContain('income exceeded expenses by this much, so the month did not overspend')
    for (const gone of ['Savings rate', 'Expense transactions recorded', 'Net after savings', 'Savings put aside', 'Six-month average']) {
      expect(cards(august).join('\n')).not.toContain(gone)
    }
  })

  it('keeps the savings lines when the frame is a strong month', () => {
    const [strong] = cards({ ...august, verdict: 'strong' })
    expect(strong).toContain('Savings put aside: 50 000 Ft')
    expect(strong).toContain('Net after savings: 66 658 Ft')
    expect(strong).toContain('Savings rate: 9% of income')
  })

  it('opens an overspent month with the shortfall', () => {
    const [deficit] = cards({ ...august, verdict: 'deficit', kpis: { ...august.kpis, operatingNet: -40_000 } })
    expect(deficit).toContain('Open with the shortfall and its size')
    expect(deficit).toContain('expenses exceeded income by 40 000 Ft')
  })

  it('names the next month in the advice', () => {
    const spread = { ...august, categoryDetail: [detail('Other Expense', 20_000, {}, 11)] }
    expect(cards(spread)[2]).toContain('Watch Other Expense in September: 120 734 Ft this month against 7963 Ft last month')
  })

  it('mentions missing rates once, in the first card', () => {
    const [first, ...rest] = cards({ ...august, kpis: { ...august.kpis, unconvertibleCount: 3 } })
    expect(first).toContain('INCOMPLETE FIGURES')
    expect(rest.join('\n')).not.toContain('INCOMPLETE FIGURES')
  })

  it('never offers the month\'s largest expense, which is usually rent', () => {
    expect(cards(august).join('\n')).not.toMatch(/\bRent\b/)
  })
})

describe('a quiet month', () => {
  const [moved, behind, advice] = cards(quietAugust)

  it('says so, and gives the largest category and the small changes', () => {
    expect(moved).toContain('Nothing moved much: expenses were 468 482 Ft against 289 708 Ft last month.')
    expect(behind).toContain('The largest category was Housing at 150 000 Ft, 32% of expenses.')
    expect(behind).toContain('up 1000 Ft')
    expect(behind).toContain('Start with the largest category, then the small changes.')
    expect(advice).toContain('Nothing needs changing')
    // July 2026's model read the floor figure as "Housing increased by 14 485 Ft".
    expect(cards(quietAugust).join('\n')).not.toContain('23 424 Ft')
  })

  it('has no small changes to give when every category is the same', () => {
    const same = { ...august, categories: august.categories.map((c) => ({ ...c, prevValue: c.value })) }
    expect(cards(same)[1]).toContain('Every category was the same as last month.')
    expect(cards(same)[1]).not.toContain('then the small changes')
  })
})

describe('before the month is over', () => {
  const [moved, behind, advice] = cards(january)

  it('gives the days on both sides, and never "last month"', () => {
    expect(moved).toContain('Part of a note for 1–10 January 2027.')
    expect(moved).toContain('Income in the first 10 days of January: 300 000 Ft')
    expect(moved).toContain('Expenses in the first 10 days of January: 120 000 Ft (up 26% from 95 000 Ft by 10 December)')
    expect(moved).toContain('Income minus expenses so far: 180 000 Ft\n')
    expect(moved).toContain('Groceries: 72 100 Ft, up 38 200 Ft (113%) from 33 900 Ft by 10 December.')
    expect(moved).toContain('The month is not over: these figures cover the first 10 days of January. Say so in the first sentence.')
    expect(behind).toContain('Groceries was spread across 6 expenses; the largest was Spar weekly shop, 16 200 Ft on 8 January.')
    expect(advice).toContain('Watch Groceries for the rest of January: 72 100 Ft so far, against 33 900 Ft by 10 December, with no single expense to cancel.')
    expect(cards(january).join('\n')).not.toMatch(/last month|next month|overspen|Running balance|NET BY MONTH|COMMITTED VERSUS ACTUAL/)
  })

  it('states expenses over income without judging them', () => {
    const [first] = cards({ ...january, kpis: { ...january.kpis, income: 0, net: -120_000, operatingNet: -120_000 } })
    expect(first).toContain('Income minus expenses so far: −120 000 Ft — the month is not over, so do not call this a shortfall')
    expect(first).toContain('Say how expenses compare with income so far, then what moved.')
  })

  it('dates a renewal', () => {
    const s = { ...january, upcoming: [{ name: 'Grocery box', category: 'Groceries', daysAway: 5, dueOn: '2027-01-15', amount: 12_990 }] }
    expect(cards(s)[2]).toContain('Grocery box renews on 15 January for 12 990 Ft.')
  })

  it('handles a category with nothing in it, now or before', () => {
    const fell = { ...january, categories: [cat('Groceries', 30_000, 30_000), cat('Travel', 0, 50_000)] }
    expect(cards(fell)[0]).toContain('Travel: nothing, against 50 000 Ft by 10 December.')
    expect(cards(fell)[1]).toContain('There was nothing in Travel, after 50 000 Ft by 10 December.')
    expect(cards(fell)[1]).toContain('Start with Travel.')
    const fresh = { ...january, categories: [cat('Travel', 90_000, null)], categoryDetail: [detail('Travel', 20_000, {}, 6)] }
    expect(cards(fresh)[0]).toContain('Travel: 90 000 Ft, with nothing in it by 10 December.')
  })

  it('gives a plain note no whole-month blocks', () => {
    const plain = buildRequests({ ...january, verdict: 'sparse' }, null).requests[0]([])
    expect(plain).toContain('Note for 1–10 January 2027.')
    expect(plain).toContain('Income in the first 10 days of January: 300 000 Ft')
    expect(plain).not.toMatch(/NET BY MONTH|COMMITTED VERSUS ACTUAL|Savings rate/)
  })

  it('does not call a busy first month empty', () => {
    const plain = buildRequests({ ...january, prev: null }, null).requests[0]([])
    expect(plain).toContain('there is nothing earlier to compare them with')
    expect(plain).not.toContain('There is very little data')
  })
})

describe('month carry-over in the prompt', () => {
  const withBalance: InsightSnapshot = { ...august, balance: { carriedIn: 330_000, closing: 710_000 } }

  it('adds one running-balance line, framed as brought forward', () => {
    for (const prompt of [cards(withBalance).join('\n'), buildRequests(withBalance, null).requests[0]([])]) {
      const line = prompt.split('\n').filter((l) => l.includes('Running balance'))
      expect(line).toHaveLength(1)
      expect(line[0]).toContain('330 000')
      expect(line[0]).toContain('710 000')
      expect(line[0]).toContain("not this month's income")
    }
  })

  it('lets a note quote the balance without tripping the figure checker', () => {
    expect(findInventedFigures('You closed the month at 710 000 Ft.', cards(withBalance)[0])).toEqual([])
  })

  it('leaves the prompt untouched when the balance is unavailable', () => {
    expect(cards({ ...august, balance: null })).toEqual(cards(august))
  })
})

describe('advice in a month that overspent or nearly did', () => {
  // July 2026 ran 2203 Ft short, its biggest rise was one purchase, and the note
  // told the owner to "leave spending as it is".
  const deficit: InsightSnapshot = {
    ...august,
    verdict: 'deficit',
    kpis: { ...august.kpis, income: 287_505, expense: 289_708, savings: 0, net: -2_203, operatingNet: -2_203, savingsRate: 0 },
  }

  it('closes the gap instead of leaving a one-off alone', () => {
    const { action } = pickStory(deficit)!
    expect(action).toMatchObject({
      kind: 'close-gap',
      verdict: 'deficit',
      gap: 2_203,
      category: 'Other Expense',
      purchase: { description: 'AirPods Pro 3', amount: 89_897 },
    })
    const prompt = cards(deficit)[2]
    expect(prompt).toContain('Expenses ran 2203 Ft over income')
    expect(prompt).toContain('Hold off on other one-off purchases in Other Expense in September.')
    expect(prompt).not.toContain('nothing to cancel')
  })

  it('names a renewal due in the category that moved as the lever', () => {
    const s = { ...deficit, upcoming: [{ name: 'Gadget plan', category: 'Other Expense', daysAway: 4, dueOn: '2026-09-04', amount: 3_990 }] }
    expect(pickStory(s)!.action).toMatchObject({ kind: 'close-gap', renewal: { name: 'Gadget plan', amount: 3_990, dueOn: '2026-09-04' } })
    expect(cards(s)[2]).toContain('Gadget plan renews on 4 September for 3990 Ft.')
  })

  describe('when nothing moved enough to headline', () => {
    // July 2026 on the live ledger: every change under the floor, rent flat. The
    // first v2.20.0 brief told it to "bring Housing back toward last month's
    // 150 000 Ft; it was 150 000 Ft this month".
    const byName = (rises: Record<string, number>) =>
      deficit.categories.map((c) => ({ ...c, prevValue: c.value - (rises[c.name] ?? 0) }))

    it('closes the gap in the day-to-day category that rose most, never a fixed cost', () => {
      const s = { ...deficit, categories: byName({ Housing: 9_000, 'Food & Groceries': 6_000, Fitness: -3_000 }) }
      const { headline, action } = pickStory(s)!
      expect(headline).toBeNull()
      expect(action).toMatchObject({ kind: 'close-gap', category: 'Food & Groceries', rose: true })
      expect(cards(s)[2]).toContain("Bring Food & Groceries back toward last month's")
      expect(cards(s)[2]).not.toContain('Bring Housing')
      expect(cards(s)[0]).not.toContain('it is what drove the shortfall')
    })

    it('trims the largest day-to-day category when none rose', () => {
      const s = { ...deficit, categories: byName({}) }
      expect(pickStory(s)!.action).toMatchObject({ kind: 'close-gap', category: 'Other Expense', rose: false })
      expect(cards(s)[2]).toContain('Trim Other Expense, the largest day-to-day category at 120 734 Ft this month, by 2203 Ft in September.')
      expect(cards(s)[2]).not.toContain('back toward')
    })

    it('advises on day-to-day spending as a whole when every category is a fixed cost', () => {
      const s = {
        ...deficit,
        categories: byName({}),
        categoryDetail: deficit.categoryDetail.map((d) => ({ ...d, largest: { ...d.largest, recurring: true } })),
      }
      expect(pickStory(s)!.action).toMatchObject({ kind: 'close-gap', category: null })
      expect(cards(s)[2]).toContain('Trim 2203 Ft from day-to-day spending in September, not from fixed costs.')
    })
  })

  it('advises on the margin in a tight month', () => {
    const tight = { ...august, verdict: 'tight' as const, kpis: { ...august.kpis, operatingNet: 30_000 } }
    expect(pickStory(tight)!.action).toMatchObject({ kind: 'close-gap', verdict: 'tight', gap: 30_000 })
    expect(cards(tight)[2]).toContain('The month kept only 30 000 Ft of its income')
  })

  it('leaves surplus months on the earlier rules', () => {
    expect(pickStory(august)!.action.kind).toBe('leave-alone')
  })
})

describe('the app\'s own words, for when the model gets its figures wrong', () => {
  const plain = (s: InsightSnapshot) => buildRequests(s, pickStory(s)).plain

  it('say what each card is for', () => {
    expect(plain(august)).toEqual([
      '116 658 Ft of income was left after expenses. The main change was in Other Expense: 120 734 Ft, up 112 771 Ft (1416%) from 7963 Ft last month.',
      'Most of the rise in Other Expense was one purchase: AirPods Pro 3, 89 897 Ft on 22 August. It was not a recurring charge. The other change was in Food & Groceries: 86 165 Ft, up 47 218 Ft (121%) from 38 947 Ft last month.',
      'There is nothing to cancel or change: AirPods Pro 3 (89 897 Ft) was a single purchase, not a recurring cost.',
    ])
  })

  it('say when more went out than came in, and when amounts are missing', () => {
    const kpis = { ...august.kpis, operatingNet: -40_000, unconvertibleCount: 1 }
    expect(plain({ ...august, verdict: 'deficit', kpis })[0]).toBe(
      'Expenses were 40 000 Ft more than income. The main change was in Other Expense: 120 734 Ft, up 112 771 Ft (1416%) from 7963 Ft last month. 1 transaction without an exchange rate is not counted.',
    )
  })

  it('say that the month is not over', () => {
    expect(plain(january)[0]).toMatch(/^In the first 10 days of January, /)
  })

  it('say that nothing moved much', () => {
    const [moved, behind, advice] = plain(quietAugust)
    expect(moved).toBe('116 658 Ft of income was left after expenses. Nothing moved much: expenses were 468 482 Ft against 289 708 Ft last month.')
    expect(behind).toMatch(/^The largest category was Housing at 150 000 Ft, 32% of expenses\. The largest changes were small: /)
    expect(behind).not.toContain('  ')
    expect(advice).toMatch(/^Nothing needs changing\. Leave spending as it is;/)
  })

  // They must pass the check they stand in for, and never read as an instruction to a model.
  it.each([['august', august], ['january', january], ['quiet', quietAugust]] as const)('use only what each card was given: %s', (_, s) => {
    const prompts = cards(s)
    plain(s).forEach((text, i) => expect(findInventedFigures(text, prompts[i])).toEqual([]))
    expect(plain(s).join(' ')).not.toMatch(/recommend/i)
  })

  it('are not there for a plain note', () => {
    expect(buildRequests({ ...august, verdict: 'sparse' }, null).plain).toEqual([])
  })
})
