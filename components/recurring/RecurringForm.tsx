'use client'

import { useEffect, useId, useMemo, useRef, useState, useTransition, type ComponentProps, type RefObject } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Archive, Trash2, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { AmountField } from '@/components/finance/AmountField'
import { CategoryPills } from '@/components/finance/CategoryPills'
import { KindStrip } from '@/components/finance/KindStrip'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { useDiscardGuard } from '@/components/ui/discard-guard'
import { Input } from '@/components/ui/input'
import { OptionSwitch } from '@/components/ui/option-switch'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { fmtAnchor, fmtDate, todayIso } from '@/lib/format'
import { hasUnsavedInput } from '@/lib/forms/unsaved'
import { useIsMobile } from '@/lib/hooks/use-is-mobile'
import { DEFAULT_BACKFILL_MONTHS, MAX_BACKFILL_MONTHS, planRecurringCatchUp } from '@/lib/recurring/backfill'
import { cadenceLimits, isValidCadenceInterval, recurringCycleSchema } from '@/lib/recurring/cadence'
// The type comes straight from the library: a 'use server' file must export only
// async functions, and re-exporting a type from one becomes a runtime value
// export in the actions loader, which throws when the module is evaluated.
import type { RecurringRuleInput } from '@/lib/recurring/create'
import { parseDateOnly, type Cadence } from '@/lib/recurring/dates'
import { catchUpText, scheduleText, unitLabel } from '@/lib/recurring/schedule-text'
import { parseAmountInput } from '@/lib/transactions/amount-input'
import type { CategoryKindName } from '@/lib/transactions/type'
import { notify } from '@/lib/ui-notify'
import { cn } from '@/lib/utils'
import { upsertRecurringRule } from '@/server-actions/recurring'

type Category = { id: string; name: string; color: string; kind: string }

/** The stored rule, as far as the sheet edits it. */
export type EditableRule = Cadence & {
  id: string
  name: string
  amount: number
  currency: string
  nextDue: string
  kind: string
  categoryId: string
  installmentPaid: number | null
  installmentTotal: number | null
  installmentEndsOn: string | null
  hasTransactions: boolean
}

/** What the sheet was opened for: an existing rule, or a new one of a kind. */
export type RecurringFormTarget = { key: number; kind: CategoryKindName; rule: EditableRule | null }

/** One unit of each sheet currency in the anchor currency, or null without a rate. */
export type AnchorRates = Record<string, number | null>

interface FormProps {
  target: RecurringFormTarget
  categories: Category[]
  anchorCurrency: string
  rates: AnchorRates
  onClose: () => void
  onArchive: (rule: EditableRule) => Promise<void>
  onDelete: (rule: EditableRule) => Promise<void>
}

const count = (min: number, message: string) => z.preprocess(
  (value) => (value === '' || value === null ? undefined : value),
  z.coerce.number(message).int(message).min(min, message).optional(),
)

const formSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  amount: z.string().refine((text) => parseAmountInput(text) > 0, 'Enter an amount'),
  currency: z.enum(['HUF', 'USD', 'EUR', 'GBP']),
  cycle: recurringCycleSchema,
  cycleInterval: z.number().int().min(1),
  nextDue: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  anchorDay: z.coerce.number().int().min(1).max(31).optional(),
  kind: z.enum(['INCOME', 'EXPENSE', 'SAVINGS']),
  categoryId: z.string().min(1, 'Select a category'),
  hasInstallment: z.boolean(),
  installmentPaid: count(0, 'Enter how many are paid'),
  installmentTotal: count(1, 'Enter how many payments there are'),
  installmentEndsOn: z.string().optional(),
  backfill: z.boolean(),
  backfillMonths: z.number().int().min(1).max(MAX_BACKFILL_MONTHS),
}).superRefine((v, ctx) => {
  if (!isValidCadenceInterval(v.cycle, v.cycleInterval)) {
    ctx.addIssue({ code: 'custom', path: ['cycleInterval'], message: 'Enter a valid interval for this unit.' })
  }
  if (!v.hasInstallment) return
  // Without a total the rule would quietly be saved as an ordinary one.
  if (v.installmentTotal === undefined) {
    ctx.addIssue({ code: 'custom', path: ['installmentTotal'], message: 'Enter how many payments there are' })
  } else if ((v.installmentPaid ?? 0) > v.installmentTotal) {
    ctx.addIssue({ code: 'custom', path: ['installmentPaid'], message: 'More are paid than there are payments' })
  }
})

type FormInput = z.input<typeof formSchema>
type FormValues = z.output<typeof formSchema>

function defaultValues({ rule, kind }: RecurringFormTarget, categories: Category[]): FormInput {
  const eligible = categories.filter((c) => c.kind === (rule?.kind ?? kind))
  const categoryId = eligible.find((c) => c.id === rule?.categoryId)?.id ?? eligible[0]?.id ?? ''
  const base = { categoryId, backfill: true, backfillMonths: DEFAULT_BACKFILL_MONTHS }
  if (!rule) {
    return {
      ...base, name: '', amount: '', currency: 'HUF', cycle: 'MONTHLY', cycleInterval: 1, kind,
      nextDue: todayIso(), hasInstallment: false,
    }
  }
  return {
    ...base,
    name: rule.name,
    amount: String(rule.amount),
    currency: rule.currency as FormValues['currency'],
    cycle: rule.cycle,
    cycleInterval: rule.cycleInterval,
    nextDue: rule.nextDue,
    anchorDay: rule.cycle === 'WEEKLY' ? undefined : rule.anchorDay ?? parseDateOnly(rule.nextDue).getUTCDate(),
    kind: rule.kind as CategoryKindName,
    hasInstallment: rule.installmentTotal != null,
    installmentPaid: rule.installmentPaid ?? 0,
    installmentTotal: rule.installmentTotal ?? undefined,
    installmentEndsOn: rule.installmentEndsOn ?? undefined,
  }
}

/**
 * Add or edit a recurring rule, in the transaction sheet's shell: a panel on the
 * right above 1024px, a bottom sheet below. `target` outlives `open`, so the
 * content holds still while the sheet slides away.
 */
export function RecurringForm({ open, target, ...props }: Omit<FormProps, 'target'> & {
  open: boolean
  target: RecurringFormTarget | null
}) {
  const useBottomSheet = useIsMobile('(max-width: 1024px)', true)
  const amountRef = useRef<HTMLInputElement>(null)
  const dirtyRef = useRef(false)
  const guard = useDiscardGuard({ open, isDirty: () => dirtyRef.current, onClose: props.onClose })

  return (
    <Sheet open={open} onOpenChange={guard.onOpenChange}>
      <SheetContent
        side={useBottomSheet ? 'bottom' : 'right'}
        showCloseButton={false}
        // As in the transaction sheet: a new entry on desktop starts at the amount,
        // and on touch the keyboard waits for a tap.
        initialFocus={useBottomSheet || target?.rule ? undefined : amountRef}
        className={cn(
          'w-full mx-auto flex flex-col gap-0 p-0 overflow-hidden',
          'max-h-[92dvh] max-w-[560px] !rounded-t-[24px]',
          'min-[1025px]:mx-0 min-[1025px]:h-full min-[1025px]:max-h-none min-[1025px]:!w-[420px] min-[1025px]:!max-w-[420px] min-[1025px]:!rounded-none',
        )}
      >
        <div className="flex justify-center pt-2.5 min-[1025px]:hidden">
          <div className="h-1.5 w-10 rounded-full bg-border" />
        </div>
        <SheetHeader className="flex-row items-center justify-between gap-2 py-1 pl-5 pr-2 min-[1025px]:pt-3">
          <SheetTitle className="text-[15px]">{target?.rule ? 'Edit recurring rule' : 'New recurring rule'}</SheetTitle>
          <SheetClose render={<Button variant="ghost" className="size-11 p-0 text-muted-foreground" />}>
            <XIcon className="size-[18px]" />
            <span className="sr-only">Close</span>
          </SheetClose>
        </SheetHeader>
        {target && <FormBody key={target.key} target={target} amountRef={amountRef} dirtyRef={dirtyRef} {...props} />}
      </SheetContent>
      {guard.dialog}
    </Sheet>
  )
}

function FormBody({ target, categories, anchorCurrency, rates, amountRef, dirtyRef, onClose, onArchive, onDelete }: FormProps & {
  amountRef: RefObject<HTMLInputElement | null>
  dirtyRef: RefObject<boolean>
}) {
  const saved = target.rule
  const id = useId()
  const [isPending, startTransition] = useTransition()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const { register, handleSubmit, watch, setValue, trigger, formState: { errors, isSubmitted } } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultValues(target, categories),
  })
  const values = watch()

  const {
    name, amount, currency, cycle, cycleInterval: interval, kind, categoryId, nextDue, anchorDay,
    hasInstallment, installmentPaid, installmentTotal, installmentEndsOn, backfill, backfillMonths,
  } = values

  const dirty = hasUnsavedInput(values, saved ? defaultValues(target, categories) : null, ['name', 'amount'])
  useEffect(() => { dirtyRef.current = dirty }, [dirtyRef, dirty])

  const eligible = categories.filter((c) => c.kind === kind)
  const amountNum = parseAmountInput(amount)
  const rate = currency === anchorCurrency ? null : rates[currency] ?? null

  // Catch-up only happens when a rule is created, and the planner is pure, so the
  // sheet can show exactly what saving would log before anything is written.
  const catchUp = useMemo(() => {
    if (saved) return null
    const paid = Number(installmentPaid) || 0
    const total = Number(installmentTotal) || null
    if (hasInstallment && (!total || paid > total)) return null
    const plan = planRecurringCatchUp({
      name: name || 'Rule',
      amount: amountNum,
      currency,
      cycle,
      cycleInterval: interval,
      nextDue,
      kind,
      categoryId: categoryId || 'preview',
      installmentPaid: hasInstallment ? paid : null,
      installmentTotal: hasInstallment ? total : null,
      backfill,
      backfillMonths,
    })
    return catchUpText(plan, { backfill, installments: hasInstallment })
  }, [saved, name, amountNum, currency, cycle, interval, nextDue, kind, categoryId, hasInstallment, installmentPaid, installmentTotal, backfill, backfillMonths])

  // Half-typed billing days keep the line on the last one that made sense: the date's own.
  const typedDay = Number(anchorDay)
  const schedule = scheduleText({
    cycle,
    cycleInterval: interval,
    anchorDay: saved && Number.isInteger(typedDay) && typedDay >= 1 && typedDay <= 31 ? typedDay : null,
  }, nextDue)

  function changeKind(next: CategoryKindName) {
    if (next === kind) return
    setValue('kind', next)
    setValue('categoryId', categories.find((c) => c.kind === next)?.id ?? '', { shouldValidate: isSubmitted })
  }

  function changeUnit(next: Cadence['cycle']) {
    if (next === 'WEEKLY') setValue('anchorDay', undefined)
    else if (saved && cycle === 'WEEKLY') {
      const restored = saved.cycle !== 'WEEKLY' && nextDue === saved.nextDue ? saved.anchorDay : null
      setValue('anchorDay', restored ?? parseDateOnly(nextDue).getUTCDate())
    }
    setValue('cycle', next)
    setValue('cycleInterval', Math.min(interval, cadenceLimits[next]))
  }

  function changeNextDue(next: string) {
    if (saved && cycle !== 'WEEKLY' && next !== nextDue) {
      const day = parseDateOnly(next).getUTCDate()
      setValue('anchorDay', next === saved.nextDue ? saved.anchorDay ?? day : day, { shouldValidate: isSubmitted })
    }
    setValue('nextDue', next)
  }

  function onSubmit(values: FormValues) {
    if (isPending) return
    const unchangedDerivedAnchor = saved?.anchorDay === null && saved.cycle === values.cycle
      && saved.nextDue === values.nextDue && values.anchorDay === parseDateOnly(values.nextDue).getUTCDate()
    const input: RecurringRuleInput = {
      ...values,
      id: saved?.id,
      amount: parseAmountInput(values.amount),
      anchorDay: values.cycle === 'WEEKLY' || unchangedDerivedAnchor ? undefined : values.anchorDay,
      scheduleSnapshot: saved ? {
        cycle: saved.cycle,
        cycleInterval: saved.cycleInterval,
        nextDue: saved.nextDue,
        anchorDay: saved.anchorDay,
      } : undefined,
      installmentSnapshot: saved ? {
        installmentPaid: saved.installmentPaid,
        installmentTotal: saved.installmentTotal,
        installmentEndsOn: saved.installmentEndsOn,
      } : undefined,
      installmentPaid: values.hasInstallment ? values.installmentPaid ?? 0 : null,
      installmentTotal: values.hasInstallment ? values.installmentTotal : null,
      installmentEndsOn: values.hasInstallment && values.installmentEndsOn ? values.installmentEndsOn : null,
    }
    startTransition(async () => {
      const result = await upsertRecurringRule(input)
      if ('error' in result) {
        toast.error(result.error)
        return
      }
      if (result.backfilledCount && result.backfilledFrom && result.backfilledTo) {
        const range = result.backfilledFrom === result.backfilledTo
          ? fmtDate(result.backfilledFrom, { short: true })
          : `${fmtDate(result.backfilledFrom, { short: true })}–${fmtDate(result.backfilledTo, { short: true })}`
        notify.success(`Added ${result.backfilledCount} catch-up transaction${result.backfilledCount === 1 ? '' : 's'} for ${range}.`)
      } else {
        notify.success(saved ? `Saved ${values.name}` : `Created ${values.name}`)
      }
      onClose()
    })
  }

  const submit = handleSubmit(onSubmit)
  const amountField = register('amount')
  // Paid and total are checked against each other, so correcting one clears the other.
  const planField = { onChange: () => { if (isSubmitted) trigger(['installmentPaid', 'installmentTotal']) } }
  const planError = errors.installmentPaid?.message ?? errors.installmentTotal?.message

  return (
    <>
      <form
        onSubmit={submit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            submit()
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pt-1.5 pb-4">
          <KindStrip label="Kind" value={kind} onChange={changeKind} />

          <AmountField
            id="rule-amount"
            kind={kind}
            sign={kind === 'INCOME' ? '+' : '−'}
            value={amount}
            onChange={(text) => setValue('amount', text, { shouldValidate: isSubmitted })}
            currency={currency}
            onCurrencyChange={(next) => setValue('currency', next)}
            inputRef={(el) => { amountField.ref(el); amountRef.current = el }}
            error={errors.amount?.message}
          >
            {rate !== null && (
              <div>
                {amountNum > 0 && <><span className="text-foreground">≈ {fmtAnchor(amountNum * rate, anchorCurrency)}</span> at </>}
                1 {currency} = {rate < 1 ? rate.toPrecision(3) : rate.toFixed(2)} {anchorCurrency}
              </div>
            )}
          </AmountField>

          <div className="space-y-1.5">
            <Input
              aria-label="Name"
              placeholder="Name"
              autoComplete="off"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? `${id}-name-error` : undefined}
              className="h-11 rounded-[12px] px-3.5 xl:h-10"
              {...register('name')}
            />
            {errors.name && <p id={`${id}-name-error`} className="text-[11px] text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <CategoryPills
              label="Category"
              categories={eligible}
              value={categoryId}
              onPick={(next) => setValue('categoryId', next, { shouldValidate: isSubmitted })}
              errorId={errors.categoryId ? `${id}-category-error` : undefined}
            />
            {errors.categoryId && <p id={`${id}-category-error`} className="text-[11px] text-destructive">{errors.categoryId.message}</p>}
          </div>

          {/* When it charges: how often, from which date, and that in words */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 max-[359px]:flex-wrap">
              <span aria-hidden className="text-[13px] text-muted-foreground">Every</span>
              <Stepper
                label="Repeats every"
                value={interval}
                min={1}
                max={cadenceLimits[cycle]}
                onChange={(next) => setValue('cycleInterval', next)}
              />
              <div role="group" aria-label="Unit" className="grid min-w-0 flex-1 grid-cols-3 gap-[3px] max-[359px]:basis-full rounded-[11px] bg-secondary p-[3px]">
                {recurringCycleSchema.options.map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    aria-pressed={cycle === unit}
                    onClick={() => changeUnit(unit)}
                    className={cn(
                      'h-10 min-w-0 rounded-[8px] text-[13px] transition-colors xl:h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                      cycle === unit ? 'bg-card text-foreground shadow-pb-1' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {unitLabel(unit, interval)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 max-[359px]:flex-wrap">
              <DatePicker
                value={nextDue}
                onChange={changeNextDue}
                display={<><span className="text-muted-foreground">Next due</span> <span className="tabular">{fmtDate(nextDue)}</span></>}
                className={cn(DATE_FIELD, saved && cycle !== 'WEEKLY' && 'max-sm:[&>svg]:hidden')}
              />
              {saved && cycle !== 'WEEKLY' && (
                <NumberField
                  label="Billing day"
                  className="w-[134px] shrink-0 max-[359px]:w-full"
                  aria-invalid={!!errors.anchorDay}
                  aria-describedby={`${id}-schedule`}
                  {...register('anchorDay')}
                />
              )}
            </div>
            <p id={`${id}-schedule`} role="status" className={cn('text-[12px] leading-[17px]', errors.anchorDay ? 'text-destructive' : 'text-muted-foreground')}>
              {errors.anchorDay ? 'Enter a billing day from 1 to 31' : schedule}
            </p>
          </div>

          <section aria-labelledby={`${id}-options`} className="space-y-1">
            <h3 id={`${id}-options`} className="text-[13px] font-medium leading-5">Options</h3>
            <div>
              {!saved && !hasInstallment && (
                <>
                  <OptionSwitch
                    id={`${id}-backfill`}
                    label="Log past charges"
                    about={catchUp ?? 'Adds the payments already made'}
                    checked={backfill}
                    onChange={(next) => setValue('backfill', next)}
                  />
                  {/* A yearly rule logs its latest charge, whatever the window. */}
                  {backfill && !(cycle === 'ANNUAL' && interval === 1) && (
                    <div className="flex items-center justify-between gap-4 pb-1.5">
                      <span aria-hidden className="text-[12px] text-muted-foreground">Months to go back</span>
                      <Stepper
                        label="Months to go back"
                        value={backfillMonths}
                        min={1}
                        max={MAX_BACKFILL_MONTHS}
                        onChange={(next) => setValue('backfillMonths', next)}
                      />
                    </div>
                  )}
                </>
              )}
              <OptionSwitch
                id={`${id}-plan`}
                label="Installment plan"
                about={(hasInstallment && Number(installmentPaid) > 0 && catchUp) || 'Stops after a set number of payments'}
                checked={hasInstallment}
                onChange={(next) => setValue('hasInstallment', next)}
              />
              {hasInstallment && (
                <div className="space-y-2 pt-1 pb-1.5">
                  <div className="flex gap-2">
                    <NumberField
                      label="Paid" placeholder="0" className="flex-1"
                      aria-invalid={!!errors.installmentPaid}
                      aria-describedby={planError ? `${id}-plan-error` : undefined}
                      {...register('installmentPaid', planField)}
                    />
                    <NumberField
                      label="out of" placeholder="12" className="flex-1"
                      aria-invalid={!!errors.installmentTotal}
                      aria-describedby={planError ? `${id}-plan-error` : undefined}
                      {...register('installmentTotal', planField)}
                    />
                  </div>
                  {planError && <p id={`${id}-plan-error`} role="alert" className="text-[11px] text-destructive">{planError}</p>}
                  <DatePicker
                    value={installmentEndsOn ?? ''}
                    onChange={(next) => setValue('installmentEndsOn', next)}
                    display={installmentEndsOn
                      ? <><span className="text-muted-foreground">Ends on</span> <span className="tabular">{fmtDate(installmentEndsOn)}</span></>
                      : <span className="text-muted-foreground">Ends on (optional)</span>}
                    className={DATE_FIELD}
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer: stays put while the fields scroll */}
        <div className="flex shrink-0 gap-2.5 border-t border-border pt-3 pl-[max(env(safe-area-inset-left),1.25rem)] pr-[max(env(safe-area-inset-right),1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {/* A rule with charges is archived, which Restore undoes; one without is deleted. */}
          {saved && (saved.hasTransactions ? (
            <Button
              type="button"
              variant="ghost"
              aria-label="Archive this rule"
              title="Archive"
              disabled={isPending}
              onClick={() => startTransition(() => onArchive(saved))}
              className="-ml-2.5 h-12 w-10 shrink-0 p-0 text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent xl:h-10"
            >
              <Archive className="size-[18px]" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              aria-label="Delete this rule"
              title="Delete"
              disabled={isPending}
              onClick={() => setConfirmDelete(true)}
              className="-ml-2.5 h-12 w-10 shrink-0 p-0 text-destructive hover:bg-transparent hover:text-destructive/75 dark:hover:bg-transparent xl:h-10"
            >
              <Trash2 className="size-[18px]" />
            </Button>
          ))}
          <Button type="submit" disabled={isPending} className="h-12 flex-1 rounded-[12px] text-[15px] xl:h-10 xl:text-sm">
            {saved ? 'Save changes' : `Add recurring ${kind.toLowerCase()}`}
            <span aria-hidden className="hidden text-[13px] opacity-75 min-[1025px]:inline">⌘↵</span>
          </Button>
        </div>
      </form>

      {saved && (
        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Delete {saved.name}?</DialogTitle>
              <DialogDescription>It has not charged anything yet. This cannot be undone.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button
                variant="destructive"
                disabled={isPending}
                onClick={() => startTransition(async () => {
                  await onDelete(saved)
                  setConfirmDelete(false)
                })}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

/** The date picker as a sheet field: its label inside, the calendar icon last. */
const DATE_FIELD = 'h-11 min-w-0 flex-1 max-[359px]:basis-full rounded-[12px] px-3.5 xl:h-10 [&>svg]:order-last [&>svg]:ml-auto'

/** A short number with its label inside the field. */
function NumberField({ label, className, ...input }: Omit<ComponentProps<'input'>, 'type'> & { label: string }) {
  return (
    <label
      className={cn(
        'flex h-11 min-w-0 items-center gap-2 rounded-[12px] border border-input px-3.5 text-base transition-colors sm:text-[13.5px] xl:h-10 dark:bg-input/30',
        'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/60 has-aria-invalid:border-destructive',
        className,
      )}
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className="tabular w-full min-w-0 flex-1 bg-transparent outline-hidden placeholder:text-muted-foreground"
        {...input}
      />
    </label>
  )
}
