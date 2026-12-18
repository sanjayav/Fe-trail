'use client'

import { useActionState, useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Database,
  Eye,
  EyeOff,
  Factory,
  Loader2,
  Sparkles,
  SquareDashed,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Badge, Button, Checkbox, Field, FormMessage, Input, Select, Stepper } from '@/components/ui'
import { cn } from '@/lib/cn'
import { setLocaleAction } from '@/server/auth/actions'
import { personalWorkspaceName } from '@/server/demo/slug'
import { signUpAction, type SignupResult } from './actions'

export interface CountryOption {
  code: string
  label: string
}

export interface SignupWizardProps {
  partner: string | null
  source: string | null
  renderedAt: number
  countries: { china: CountryOption[]; eu: CountryOption[]; other: CountryOption[] }
  industryRoles: readonly string[]
  teamSizes: readonly string[]
  days: number
}

type Step = 1 | 2 | 3
type OwnerType = 'organization' | 'individual'
const initial: SignupResult = { ok: true }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Three-step self-serve sign-up: account → how you'll explore → sample data. */
export function SignupWizard({
  partner,
  source,
  renderedAt,
  countries,
  industryRoles,
  teamSizes,
  days,
}: SignupWizardProps) {
  const t = useTranslations('sandbox.signup')
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const router = useRouter()
  const uiLocale = useLocale()
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [state, formAction, isPending] = useActionState(signUpAction, initial)
  const [, startTransition] = useTransition()
  const [localePending, startLocale] = useTransition()
  const [step, setStep] = useState<Step>(1)
  const [ownerType, setOwnerType] = useState<OwnerType | null>(null)
  const [industry, setIndustry] = useState<string>('')
  const [showPassword, setShowPassword] = useState(false)
  const [personName, setPersonName] = useState('')
  const [choice, setChoice] = useState<'yes' | 'no' | null>(null)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})

  const serverErrors = state.ok ? undefined : state.fieldErrors
  const err = (name: string) => clientErrors[name] ?? serverErrors?.[name]
  const aria = (name: string) =>
    err(name) ? { 'aria-invalid': true as const, 'aria-describedby': `${id(name)}-error` } : {}

  // A server-side validation failure jumps back to the step that holds the first bad field.
  useEffect(() => {
    if (!state.ok && state.step) setStep(state.step)
  }, [state])
  // Move focus to the new step's heading (not on first paint).
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    headingRef.current?.focus({ preventScroll: true })
  }, [step])

  const value = (name: string): string => {
    const el = formRef.current?.elements.namedItem(name)
    return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value.trim() : ''
  }

  function validate(s: Step): boolean {
    const e: Record<string, string> = {}
    if (s === 1) {
      if (value('name').length < 2) e.name = t('errors.nameRequired')
      if (!EMAIL_RE.test(value('email'))) e.email = t('errors.invalidEmail')
      if (value('password').length < 10) e.password = t('errors.passwordTooShort')
    }
    if (s === 2) {
      if (!ownerType) e.ownerType = t('errors.ownerTypeRequired')
      if (ownerType === 'organization') {
        if (value('company').length < 2) e.company = t('errors.companyRequired')
        if (!value('country')) e.country = t('errors.countryRequired')
        if (!industry) e.industryRole = t('errors.industryRequired')
      }
    }
    setClientErrors(e)
    return Object.keys(e).length === 0
  }

  function goNext() {
    if (validate(step)) setStep((s) => (s < 3 ? ((s + 1) as Step) : s))
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (step !== 3) {
      goNext()
      return
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter
    const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null)
    const sample = fd.get('sample') === 'no' ? 'no' : 'yes'
    fd.set('sample', sample)
    setChoice(sample)
    startTransition(() => formAction(fd))
  }

  const stepLabels: { label: string; state: 'done' | 'current' | 'todo' }[] = ([1, 2, 3] as const).map((n) => ({
    label: t(`steps.${n}`),
    state: n < step ? 'done' : n === step ? 'current' : 'todo',
  }))
  const workspacePreview = personName.trim().length >= 2 ? personalWorkspaceName(personName) : null

  return (
    <div className="overflow-hidden card-surface shadow-md">
      <div className="border-b border-border bg-surface-2/60 px-6 py-4 sm:px-8">
        <Stepper steps={stepLabels} label={t('steps.label')} />
      </div>

      <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-7 p-6 sm:p-8">
        <input type="hidden" name="partner" value={partner ?? ''} />
        <input type="hidden" name="source" value={source ?? ''} />
        <input type="hidden" name="t0" value={renderedAt} />
        <input type="hidden" name="ownerType" value={ownerType ?? ''} />
        <input type="hidden" name="industryRole" value={industry} />
        <input type="hidden" name="locale" value={uiLocale === 'en' ? 'en' : 'zh-CN'} />
        {/* Honeypot: invisible to people and assistive tech, irresistible to bots. */}
        <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
          <label htmlFor={id('website')}>{t('honeypot')}</label>
          <input id={id('website')} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>

        {/* ── Step 1: account ─────────────────────────────────────────────── */}
        <section hidden={step !== 1} className="flex flex-col gap-6" aria-labelledby={id('h1')}>
          <header>
            <h2
              id={id('h1')}
              ref={step === 1 ? headingRef : undefined}
              tabIndex={-1}
              className="display-sm text-fg outline-none"
            >
              {t('account.title')}
            </h2>
            <p className="mt-2 text-pretty text-muted">{t('account.description', { days })}</p>
          </header>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fields.name')} htmlFor={id('name')} required error={err('name')}>
              <Input
                id={id('name')}
                name="name"
                autoComplete="name"
                maxLength={120}
                placeholder={t('placeholders.name')}
                onChange={(e) => setPersonName(e.target.value)}
                {...aria('name')}
              />
            </Field>
            <Field label={t('fields.email')} htmlFor={id('email')} required error={err('email')}>
              <Input
                id={id('email')}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={200}
                placeholder={t('placeholders.email')}
                {...aria('email')}
              />
            </Field>
          </div>
          {!state.ok && state.emailTaken ? (
            <p className="-mt-3 text-caption text-muted">
              {t('emailTakenHint')}{' '}
              <Link href="/login" className="font-medium text-fg underline-offset-4 hover:underline">
                {t('signIn')}
              </Link>
            </p>
          ) : null}
          <Field
            label={t('fields.password')}
            htmlFor={id('password')}
            required
            error={err('password')}
            hint={t('hints.password')}
          >
            <div className="relative">
              <Input
                id={id('password')}
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={10}
                maxLength={200}
                className="pr-10"
                {...aria('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-control text-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-[13px] leading-5 font-medium text-fg">{t('fields.language')}</legend>
            <div className="grid grid-cols-2 gap-2 sm:max-w-sm" aria-busy={localePending || undefined}>
              {(
                [
                  { v: 'zh-CN', label: '简体中文' },
                  { v: 'en', label: 'English' },
                ] as const
              ).map((o) => (
                <label
                  key={o.v}
                  lang={o.v}
                  className={cn(
                    'flex h-10 cursor-pointer items-center justify-center rounded-control border text-sm transition-colors duration-150',
                    uiLocale === o.v
                      ? 'border-accent bg-accent-soft font-medium text-accent'
                      : 'border-border bg-surface text-muted hover:border-strong hover:text-fg',
                  )}
                >
                  <input
                    type="radio"
                    name="localeChoice"
                    value={o.v}
                    checked={uiLocale === o.v}
                    disabled={localePending}
                    onChange={() =>
                      startLocale(async () => {
                        await setLocaleAction(o.v)
                        router.refresh()
                      })
                    }
                    className="sr-only"
                  />
                  {o.label}
                </label>
              ))}
            </div>
            <p className="text-label text-subtle">{t('hints.language')}</p>
          </fieldset>
        </section>

        {/* ── Step 2: how will you explore ────────────────────────────────── */}
        <section hidden={step !== 2} className="flex flex-col gap-6" aria-labelledby={id('h2')}>
          <header>
            <h2
              id={id('h2')}
              ref={step === 2 ? headingRef : undefined}
              tabIndex={-1}
              className="display-sm text-fg outline-none"
            >
              {t('explore.title')}
            </h2>
            <p className="mt-2 text-pretty text-muted">{t('explore.description')}</p>
          </header>
          <div role="radiogroup" aria-label={t('explore.title')} className="grid gap-3 sm:grid-cols-2">
            <ChoiceCard
              icon={Building2}
              title={t('explore.organization.title')}
              body={t('explore.organization.body')}
              selected={ownerType === 'organization'}
              onSelect={() => setOwnerType('organization')}
            />
            <ChoiceCard
              icon={UserRound}
              title={t('explore.individual.title')}
              body={t('explore.individual.body')}
              selected={ownerType === 'individual'}
              onSelect={() => setOwnerType('individual')}
            />
          </div>
          {err('ownerType') ? (
            <p role="alert" className="-mt-3 text-label text-danger">
              {err('ownerType')}
            </p>
          ) : null}

          <div hidden={ownerType !== 'organization'} className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('fields.company')} htmlFor={id('company')} required error={err('company')}>
                <Input
                  id={id('company')}
                  name="company"
                  autoComplete="organization"
                  maxLength={200}
                  placeholder={t('placeholders.company')}
                  {...aria('company')}
                />
              </Field>
              <Field
                label={t('fields.companyZh')}
                htmlFor={id('companyZh')}
                aside={<span className="text-label text-subtle">{t('optional')}</span>}
              >
                <Input
                  id={id('companyZh')}
                  name="companyZh"
                  lang="zh-CN"
                  maxLength={200}
                  placeholder={t('placeholders.companyZh')}
                />
              </Field>
              <Field label={t('fields.country')} htmlFor={id('country')} required error={err('country')}>
                <Select id={id('country')} name="country" defaultValue="" autoComplete="country" {...aria('country')}>
                  <option value="" disabled>
                    {t('placeholders.select')}
                  </option>
                  <optgroup label={t('countryGroups.china')}>
                    {countries.china.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t('countryGroups.eu')}>
                    {countries.eu.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t('countryGroups.other')}>
                    {countries.other.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                </Select>
              </Field>
              <Field
                label={t('fields.teamSize')}
                htmlFor={id('teamSize')}
                aside={<span className="text-label text-subtle">{t('optional')}</span>}
              >
                <Select id={id('teamSize')} name="teamSize" defaultValue="">
                  <option value="">{t('placeholders.select')}</option>
                  {teamSizes.map((v) => (
                    <option key={v} value={v}>
                      {t(`teamSize.${v}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-[13px] leading-5 font-medium text-fg">
                {t('fields.industryRole')}
                <span className="ml-0.5 text-danger" aria-hidden>
                  *
                </span>
              </legend>
              <div role="radiogroup" aria-label={t('fields.industryRole')} className="flex flex-wrap gap-2">
                {industryRoles.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={industry === r}
                    onClick={() => setIndustry(r)}
                    className={cn(
                      'h-9 rounded-full border px-3.5 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      industry === r
                        ? 'border-accent bg-accent-soft font-medium text-accent'
                        : 'border-border bg-surface text-muted hover:border-strong hover:text-fg',
                    )}
                  >
                    {t(`industry.${r}`)}
                  </button>
                ))}
              </div>
              {err('industryRole') ? (
                <p role="alert" className="text-label text-danger">
                  {err('industryRole')}
                </p>
              ) : null}
            </fieldset>
          </div>

          <div
            hidden={ownerType !== 'individual'}
            className="flex items-start gap-3 rounded-control border border-border bg-surface-2/60 p-4"
          >
            <SquareDashed className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
            <div className="min-w-0 text-[13px]">
              <p className="font-medium text-fg">{t('explore.individual.previewLabel')}</p>
              <p className="mt-0.5 text-muted">
                {workspacePreview
                  ? uiLocale === 'en'
                    ? workspacePreview.en
                    : workspacePreview.zh
                  : t('explore.individual.previewEmpty')}
              </p>
            </div>
          </div>
        </section>

        {/* ── Step 3: sample data ─────────────────────────────────────────── */}
        <section hidden={step !== 3} className="flex flex-col gap-6" aria-labelledby={id('h3')}>
          <header>
            <h2
              id={id('h3')}
              ref={step === 3 ? headingRef : undefined}
              tabIndex={-1}
              className="display-sm text-fg outline-none"
            >
              {t('sample.title')}
            </h2>
            <p className="mt-2 text-pretty text-muted">{t('sample.description')}</p>
          </header>
          <div className="grid gap-3">
            <SubmitChoice
              name="sample"
              value="yes"
              icon={Factory}
              title={t('sample.yes.title')}
              body={t('sample.yes.body')}
              badge={t('sample.recommended')}
              pending={isPending && choice === 'yes'}
              pendingLabel={t('sample.yes.pending')}
              disabled={isPending}
            />
            <SubmitChoice
              name="sample"
              value="no"
              icon={Database}
              title={t('sample.no.title')}
              body={t('sample.no.body')}
              pending={isPending && choice === 'no'}
              pendingLabel={t('sample.no.pending')}
              disabled={isPending}
            />
          </div>
          <Checkbox id={id('contactConsent')} name="contactConsent" label={t('fields.contactConsent')} />
          <p className="text-label text-subtle">{t('sample.fictionalNote')}</p>
        </section>

        {!state.ok ? <FormMessage state={{ ok: false, error: state.error }} /> : null}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
          {step > 1 ? (
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => {
                setClientErrors({})
                setStep((s) => (s > 1 ? ((s - 1) as Step) : s))
              }}
            >
              <ArrowLeft aria-hidden />
              {t('back')}
            </Button>
          ) : (
            <span className="text-caption text-subtle">{t('noCard')}</span>
          )}
          {step < 3 ? (
            <Button type="submit">
              {t('next')}
              <ArrowRight aria-hidden />
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-caption text-subtle">
              <Sparkles className="size-3.5" aria-hidden />
              {t('sample.pick')}
            </span>
          )}
        </div>
      </form>
    </div>
  )
}

function ChoiceCard({
  icon: Icon,
  title,
  body,
  selected,
  onSelect,
}: {
  icon: LucideIcon
  title: string
  body: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex h-full flex-col items-start gap-3 rounded-card border p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected
          ? 'border-accent bg-accent-soft/60 shadow-xs ring-3 ring-accent/10'
          : 'border-border bg-surface hover:border-strong hover:bg-surface-2/60',
      )}
    >
      <span
        className={cn(
          'grid size-9 place-items-center rounded-control border',
          selected ? 'border-accent/30 bg-surface text-accent' : 'border-border bg-surface-2 text-muted',
        )}
      >
        <Icon className="size-4" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="flex flex-col gap-1">
        <span className="heading-sm text-fg">{title}</span>
        <span className="text-caption text-muted">{body}</span>
      </span>
    </button>
  )
}

function SubmitChoice({
  name,
  value,
  icon: Icon,
  title,
  body,
  badge,
  pending,
  pendingLabel,
  disabled,
}: {
  name: string
  value: string
  icon: LucideIcon
  title: string
  body: string
  badge?: string
  pending: boolean
  pendingLabel: string
  disabled: boolean
}) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={cn(
        'group flex w-full items-start gap-4 rounded-card border p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait',
        badge
          ? 'border-accent/40 bg-accent-soft/40 hover:border-accent hover:bg-accent-soft/70'
          : 'border-border bg-surface hover:border-strong hover:bg-surface-2/60',
        disabled && !pending && 'opacity-60',
      )}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-control border',
          badge ? 'border-accent/30 bg-surface text-accent' : 'border-border bg-surface-2 text-muted',
        )}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
        ) : (
          <Icon className="size-4" strokeWidth={1.75} aria-hidden />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="heading-sm text-fg">{title}</span>
          {badge ? <Badge tone="accent">{badge}</Badge> : null}
        </span>
        <span className="text-caption text-muted" aria-live="polite">
          {pending ? pendingLabel : body}
        </span>
      </span>
      <ArrowRight
        className="mt-2.5 size-4 shrink-0 text-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-fg motion-reduce:transition-none"
        aria-hidden
      />
    </button>
  )
}
