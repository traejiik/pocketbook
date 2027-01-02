import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { amountWidth, Line, lineWidth, nameWidth } from '@/components/placeholders/parts'
import { SETTINGS_INPUT, SETTINGS_ROW, SettingsButtons, SettingsCard } from '@/components/settings/rows'
import { SETTINGS_SECTIONS } from '@/components/shell/nav'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { settingsPlace } from '@/lib/settings/place'
import { cn } from '@/lib/utils'

/** The list and the page beside it. A phone has room for one: the list at `/settings`, the page elsewhere. */
export function SettingsPlaceholder({ path }: { path: string }) {
  const section = settingsPlace(path)?.section ?? null
  const open = section ?? 'money'
  return (
    <div className="mx-auto grid w-full max-w-[1320px] items-start gap-3 px-5 pb-9 pt-1.5 md:grid-cols-[264px_minmax(0,1fr)] md:px-7 wide:grid-cols-[340px_minmax(0,1fr)]">
      <div className={cn('min-w-0', section && 'max-md:hidden')}>
        <div className="grid gap-2.5 md:gap-3">
          <div className={cn('flex items-center gap-4 rounded-[26px] bg-tile px-6 py-[22px] text-tile-foreground md:gap-3 md:p-[18px] wide:gap-4 wide:px-6 wide:py-[22px]', open === 'profile' && 'md:outline-2 md:outline-offset-3 md:outline-foreground')}>
            <Skeleton tone="ink" className="size-16 shrink-0 rounded-full md:size-[52px] wide:size-16" />
            <span className="min-w-0 flex-1"><Line h={28} w={72} bar={17} tone="ink" /><Line h={18} w={118} bar={10} tone="ink" /></span>
            <ChevronRight className="size-4 shrink-0 md:hidden" />
          </div>
          <ul className="calm-card p-2">
            {SETTINGS_SECTIONS.filter((s) => s.id !== 'profile').map(({ id, label, icon: Icon }, i) => (
              <li key={id} className={cn('flex min-h-[68px] items-center gap-3.5 rounded-[20px] px-3.5 py-2', open === id && 'md:bg-foreground/10')}>
                <Icon className="size-5 shrink-0" />
                <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium leading-5">{label}</span><Line h={18} w={lineWidth(i)} bar={10} /></span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground md:hidden" />
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className={cn('grid min-w-0 gap-2.5 md:gap-3', !section && 'max-md:hidden')}>
        {open === 'money' ? <Money /> : open === 'profile' ? <Profile /> : <Other />}
      </div>
    </div>
  )
}

function Row({ label, sub, value, opens = true }: { label: ReactNode; sub?: ReactNode; value?: ReactNode; opens?: boolean }) {
  return (
    <div data-row className={SETTINGS_ROW}>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-medium leading-5">{label}</span>
        {sub && <span className="block text-[13px] leading-[18px] text-muted-foreground">{sub}</span>}
      </span>
      {value}
      {opens && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
    </div>
  )
}

const SWITCH = <Skeleton className="h-[30px] w-[52px] shrink-0 rounded-full" />

function Money() {
  return (
    <>
      <SettingsCard title="Wallet">
        <Row label="Main currency" sub="Every total uses it" value={<Line h={20} w={34} />} />
        <Row label="Starting balance" sub={<Line h={18} w={112} bar={10} />} value={<Line h={20} w={82} />} />
        <Row label="Subscriptions" sub="Grouped on Recurring" value={<Line h={20} w={92} />} />
      </SettingsCard>
      <SettingsCard title="Exchange rates">
        <Row label="Update rates daily" sub={<Line h={18} w={138} bar={10} />} value={SWITCH} opens={false} />
        {[0, 1, 2].map((i) => <Row key={i} label={<Line h={20} w={34} />} sub={<Line h={18} w={lineWidth(i)} bar={10} />} value={<Line h={20} w={amountWidth(i)} />} />)}
        <Row label="Add a currency" />
        <span className="flex min-h-7 items-center pt-1.5 pb-0.5"><Line h={18} w={176} bar={10} /></span>
      </SettingsCard>
    </>
  )
}

function Profile() {
  return (
    <>
      <SettingsCard title="Identity">
        <div className="grid gap-x-4 md:grid-cols-2">
          <Field label="Display Name"><Line h={20} w={72} /></Field>
          <Field label="Instance name"><Line h={20} w={96} /></Field>
        </div>
        <SettingsButtons><Button disabled>Save names</Button></SettingsButtons>
      </SettingsCard>
      <SettingsCard title="Sign-in page">
        <Row label="Show full email" sub="Anyone who opens the sign-in page can see it" value={SWITCH} opens={false} />
      </SettingsCard>
      <SettingsCard title="Password">
        <Field label="Current password" />
        <div className="grid gap-x-4 md:grid-cols-2"><Field label="New password" /><Field label="Repeat new password" /></div>
        <SettingsButtons><Button disabled>Update password</Button></SettingsButtons>
      </SettingsCard>
    </>
  )
}

/** A section no link leads to often enough to have its own. */
function Other() {
  return (
    <SettingsCard>
      {[0, 1, 2].map((i) => <Row key={i} label={<Line h={20} w={nameWidth(i)} />} sub={<Line h={18} w={lineWidth(i)} bar={10} />} value={<Line h={20} w={amountWidth(i)} />} opens={false} />)}
    </SettingsCard>
  )
}

function Field({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="min-w-0 pt-2 pb-2.5">
      <span className="mb-1.5 block text-[13.5px] font-medium leading-5">{label}</span>
      <span className={cn(SETTINGS_INPUT, 'flex items-center border')}>{children}</span>
    </div>
  )
}
