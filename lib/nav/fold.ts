// When the mobile tab bar folds into its current tab (components/shell/MobileNav.tsx).
// Distance in one direction decides, not speed, so a slow drag counts and a jitter does not.

/** Scrolling this far in one direction folds or unfolds the bar. */
export const FOLD_DISTANCE = 16;
/** This close to the top the bar is always open. */
export const TOP_ZONE = 12;

export interface FoldState {
  folded: boolean;
  top: number;
  /** Which way the last movement went: 1 down, -1 up, 0 none yet. */
  direction: number;
  /** Where the current direction started. */
  anchor: number;
}

export const UNFOLDED: FoldState = { folded: false, top: 0, direction: 0, anchor: 0 };

/** The next state for a scroll position. `maxTop` clamps iOS's bounce past either end. */
export function foldOnScroll(state: FoldState, scrollTop: number, maxTop: number): FoldState {
  const top = Math.max(0, Math.min(scrollTop, maxTop));
  const direction = Math.sign(top - state.top) || state.direction;
  const anchor = direction === state.direction ? state.anchor : state.top;
  const run = top - anchor;
  const folded = top >= TOP_ZONE && (Math.abs(run) > FOLD_DISTANCE ? run > 0 : state.folded);
  return { folded, top, direction, anchor };
}

/** Opened by hand: only a further scroll down from here folds it again. */
export function unfoldHere(state: FoldState): FoldState {
  return { ...state, folded: false, anchor: state.top };
}
