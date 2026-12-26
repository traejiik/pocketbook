/**
 * Sits beside the anchor figure of a payment an automation converted (40 RON),
 * to tell it from one logged by hand in a tracked currency. The row's accessible
 * name says "converted from …", so the dot itself stays out of it.
 */
export function ConvertedDot() {
  return <span title="Converted automatically" className="size-1 shrink-0 rounded-full bg-muted-foreground/70" aria-hidden />;
}
