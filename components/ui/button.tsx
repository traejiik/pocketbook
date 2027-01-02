import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Two heights, both fully rounded: 44px, and 52px for login, setup and the main
 * button of a sheet. Places that use it set neither a height nor corners.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition-[color,background-color,box-shadow,transform] outline-hidden select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        /** Every other action, on a card or a sheet. */
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-foreground/12 aria-expanded:bg-foreground/12",
        /** Every other action on the page or a grey list, where grey would not show. */
        surface:
          "bg-card text-foreground hover:bg-accent aria-expanded:bg-accent",
        /** The likely answer on a grey card, where full blue would outshine the sheet's main button. */
        tint:
          "bg-primary/26 text-foreground hover:bg-primary/34",
        /** The main action on a blue tile, where blue would not show, and the one beside it. */
        tile:
          "bg-tile-foreground text-tile hover:bg-tile-foreground/90 focus-visible:ring-tile-foreground/50",
        "tile-quiet":
          "bg-tile-foreground/10 text-tile-foreground hover:bg-tile-foreground/16 focus-visible:ring-tile-foreground/50 dark:bg-background/34 dark:hover:bg-background/45",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive-solid text-destructive-foreground hover:bg-destructive-solid/90 focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 gap-2 px-[18px] text-sm",
        lg: "h-[52px] gap-2 px-6 text-[15px]",
        /** The main button of a sheet: 52px on phones and tablets, 44px on desktop. */
        sheet: "h-[52px] gap-2 px-5 text-[15px] xl:h-11 xl:text-sm",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

interface ButtonProps extends ButtonPrimitive.Props, VariantProps<typeof buttonVariants> {
  icon?: LucideIcon
  iconAfter?: LucideIcon
}

function Button({ className, variant = "default", size = "default", icon: Icon, iconAfter: IconAfter, children, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {Icon && <Icon />}
      {children}
      {IconAfter && <IconAfter />}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
