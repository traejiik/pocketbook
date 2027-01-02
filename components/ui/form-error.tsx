import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * What is wrong with a form, in the sheet's footer above Save, where it never scrolls out
 * of sight. The bell does not keep it: the owner is still there to fix it.
 */
export function FormError({ children, className }: { children?: ReactNode; className?: string }) {
  if (!children) return null
  return <p role="alert" className={cn('basis-full text-[12.5px] leading-[18px] text-destructive', className)}>{children}</p>
}
