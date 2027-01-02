"use client"

import * as React from "react"
import { Drawer as SheetPrimitive } from "@base-ui/react/drawer"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-foreground/38 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-150 dark:bg-background/62 data-swiping:duration-0 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs",
        className
      )}
      {...props}
    />
  )
}

/**
 * A panel from the right, or from the bottom on phones and tablets. It owns the frame:
 * size, corners, grab bar and, through `SheetHeader`, the title row and the X.
 *
 * From the bottom it can be dragged down to close; from the right it ignores swipes.
 * Both share one tree, so turning a tablet past 1024px moves the sheet without losing
 * what was typed in it.
 *
 * Touch drags work anywhere the content is scrolled to its top. A mouse only drags the
 * grab bar, so text stays selectable. Put `data-base-ui-swipe-ignore` on anything inside
 * that handles its own drags.
 */
function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: SheetPrimitive.Popup.Props & { side?: "right" | "bottom" }) {
  const draggable = side === "bottom"
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Viewport
        className="fixed inset-0 z-50"
        data-base-ui-swipe-ignore={draggable ? undefined : ""}
      >
        <SheetPrimitive.Popup
          data-slot="sheet-content"
          data-side={side}
          className={cn(
            "group/sheet fixed z-50 flex flex-col overflow-hidden outline-none bg-card text-sm text-foreground shadow-lg will-change-transform transition-transform duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:duration-[200ms] data-ending-style:ease-[cubic-bezier(0.4,0,1,1)]",
            "data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:mx-auto data-[side=bottom]:w-full data-[side=bottom]:max-w-[560px] data-[side=bottom]:max-h-[86dvh] data-[side=bottom]:rounded-t-[28px] data-[side=bottom]:[transform:translateY(var(--drawer-swipe-movement-y,0px))] data-[side=bottom]:shadow-[0_3rem_0_hsl(var(--card))] data-[side=bottom]:data-ending-style:translate-y-full data-[side=bottom]:data-starting-style:translate-y-full",
            "data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-[420px] data-[side=right]:max-w-full data-[side=right]:rounded-l-[28px] data-[side=right]:data-ending-style:translate-x-full data-[side=right]:data-starting-style:translate-x-full",
            className
          )}
          {...props}
        >
          {draggable && (
            <div aria-hidden className="flex shrink-0 cursor-grab select-none justify-center pt-3 pb-3.5 active:cursor-grabbing">
              <div className="h-1.5 w-10 rounded-full bg-border" />
            </div>
          )}
          <SheetPrimitive.Content className="contents">{children}</SheetPrimitive.Content>
        </SheetPrimitive.Popup>
      </SheetPrimitive.Viewport>
    </SheetPortal>
  )
}

/**
 * The title row: a title, one small line under it, and the X. Every sheet has exactly
 * one. `children` is a full-width row below.
 */
function SheetHeader({
  title,
  description,
  children,
}: {
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div
      data-slot="sheet-header"
      className="shrink-0 px-5 pb-2 group-data-[side=right]/sheet:px-6 group-data-[side=right]/sheet:pt-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <SheetPrimitive.Title
            data-slot="sheet-title"
            className="text-[18px] leading-[26px] font-semibold tracking-[-0.015em]"
          >
            {title}
          </SheetPrimitive.Title>
          {description && (
            <SheetPrimitive.Description
              data-slot="sheet-description"
              className="truncate text-[12.5px] leading-[18px] text-muted-foreground"
            >
              {description}
            </SheetPrimitive.Description>
          )}
        </div>
        <SheetPrimitive.Close
          data-slot="sheet-close"
          render={
            <Button
              variant="ghost"
              size="icon"
              className="-mt-1 -mr-2 bg-foreground/6 hover:bg-foreground/11 dark:hover:bg-foreground/11"
            />
          }
        >
          <XIcon className="size-[18px]" />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
      </div>
      {children}
    </div>
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

export { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetFooter }
