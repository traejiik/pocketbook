import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Something that is not there yet. `ink` is for a coloured top or a blue tile, where it takes the text's colour. */
function Skeleton({ tone = "plain", className, ...props }: ComponentProps<"span"> & { tone?: "plain" | "ink" }) {
  return (
    <span
      data-slot="skeleton"
      className={cn("placeholder-fade block rounded-md", tone === "ink" ? "bg-current/24" : "bg-foreground/11", className)}
      {...props}
    />
  )
}

export { Skeleton }
