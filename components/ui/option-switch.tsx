import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/** One switch under a sheet's Options heading. `effect` says what flipping it does. */
export function OptionSwitch({ id, label, about, checked, onChange, effect }: {
  id: string
  label: string
  about: string
  checked: boolean
  onChange: (next: boolean) => void
  effect?: ReactNode
}) {
  return (
    <>
      <div className="flex min-h-[52px] items-center justify-between gap-4">
        <div>
          <Label htmlFor={id} className="text-[13px] font-normal leading-[19px] text-foreground">{label}</Label>
          <div id={`${id}-about`} className="tabular text-[12px] leading-[17px] text-muted-foreground">{about}</div>
        </div>
        <Switch id={id} aria-describedby={`${id}-about`} checked={checked} onCheckedChange={onChange} />
      </div>
      {effect && <p role="status" className="tabular pb-3 text-[12px] leading-[17px] text-muted-foreground">{effect}</p>}
    </>
  )
}
