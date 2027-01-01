/**
 * The look of every "choose one of these" control: a round track with round options,
 * the chosen one raised. Sizes stay with each control.
 */

/** Behind the options. Shows on a card, a sheet and the page alike. */
export const PICKER_TRACK = 'gap-[3px] rounded-full bg-foreground/8 p-[3px]'
export const PICKER_OPTION =
  'rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'
export const PICKER_ON = 'bg-card text-foreground shadow-pb-1'
export const PICKER_OFF = 'text-muted-foreground hover:text-foreground'
