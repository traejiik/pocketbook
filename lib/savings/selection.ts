/** What the Savings page is showing. The chart, the pot tiles and the table all follow it. */
export type SavingsSelection = {
  /** Null is the total. */
  pot: string | null
  /** The chart's month, `YYYY-MM`. */
  month: string
  /** The table's open months. */
  open: string[]
}

export type SavingsAction =
  | { type: 'month'; month: string }
  | { type: 'row'; month: string }
  | { type: 'pot'; pot: string | null }

export function startSelection(todayMonth: string): SavingsSelection {
  return { pot: null, month: todayMonth, open: [todayMonth] }
}

/** `chart` is the months drawn, ending with this one. Older and later months are only in the table. */
export function savingsReducer(chart: string[]) {
  return (state: SavingsSelection, action: SavingsAction): SavingsSelection => {
    if (action.type === 'month') return { ...state, month: action.month, open: [action.month] }
    if (action.type === 'pot') return { ...startSelection(chart[chart.length - 1]), pot: action.pot === state.pot ? null : action.pot }
    if (state.open.includes(action.month)) return { ...state, open: state.open.filter((m) => m !== action.month) }
    return { ...state, month: chart.includes(action.month) ? action.month : state.month, open: [...state.open, action.month] }
  }
}
