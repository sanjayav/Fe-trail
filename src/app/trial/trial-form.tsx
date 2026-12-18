'use client'

import { useActionState, useId, useState, useTransition, type FormEvent } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowRight, CheckCircle2, Lock, RotateCcw } from 'lucide-react'
import { Button, Checkbox, Field, FormMessage, Input, Select, Textarea, buttonClasses } from '@/components/ui'
import { cn } from '@/lib/cn'
import { submitLeadAction, type LeadActionResult } from './actions'

type Kind = 'trial' | 'full_platform'
export interface CountryOption {
  code: string
  label: string
}

export interface TrialFormProps {
  initialKind: Kind
  partner: string | null
  source: string | null
  renderedAt: number
  countries: { china: CountryOption[]; eu: CountryOption[]; other: CountryOption[] }
  productOptions: readonly string[]
  companySizes: readonly string[]
  supplierCounts: readonly string[]
}

const initial: LeadActionResult = { ok: true }

/** Owns the request kind (tabs) and a remount key so "submit another" starts clean. */
export function TrialExperience(props: TrialFormProps) {
  const t = useTranslations('trial')
  const [kind, setKind] = useState<Kind>(props.initialKind)
  const [round, setRound] = useState(0)

  function selectKind(next: Kind) {
    setKind(next)
    const url = new URL(window.location.href)
    url.searchParams.set('kind', next)
    window.history.replaceState(null, '', url)
  }

  return (
    <div className="overflow-hidden card-surface shadow-md">
      <div
        role="tablist"
        aria-label={t('tabs.label')}
        className="grid grid-cols-2 border-b border-border bg-surface-2/60 p-1.5"
      >
        {(['trial', 'full_platform'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={kind === k}
            aria-controls="trial-panel"
            onClick={() => selectKind(k)}
            className={cn(
              'rounded-control px-3 py-2 text-[13px] leading-5 font-medium text-balance transition-colors duration-150',
              kind === k ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
            )}
          >
            {t(`tabs.${k}`)}
          </button>
        ))}
      </div>
      <div id="trial-panel" role="tabpanel" aria-labelledby={`tab-${kind}`}>
        <TrialForm key={round} {...props} kind={kind} onReset={() => setRound((r) => r + 1)} />
      </div>
    </div>
  )
}

function TrialForm({
  kind,
  partner,
  source,
  renderedAt,
  countries,
  productOptions,
  companySizes,
  supplierCounts,
  onReset,
}: TrialFormProps & { kind: Kind; onReset: () => void }) {
  const t = useTranslations('trial')
  const uid = useId()
  const [state, formAction, isPending] = useActionState(submitLeadAction, initial)
  const [, startTransition] = useTransition()
  const fe = state.ok ? undefined : state.fieldErrors
  const id = (name: string) => `${uid}-${name}`
  const err = (name: string) => fe?.[name]
  const aria = (name: string) =>
    err(name) ? { 'aria-invalid': true as const, 'aria-describedby': `${id(name)}-error` } : {}

  // Submit via a transition so React doesn't reset the fields when validation fails.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => formAction(fd))
  }

  if (state.ok && state.data) {
    return <SuccessPanel kind={state.data.kind} onReset={onReset} />
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-7 p-6 sm:p-8">
      <header>
        <h2 className="display-sm text-balance text-fg">{t(`form.title.${kind}`)}</h2>
        <p className="mt-2 text-pretty text-muted">{t(`form.description.${kind}`)}</p>
      </header>

      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="partner" value={partner ?? ''} />
      <input type="hidden" name="source" value={source ?? ''} />
      <input type="hidden" name="t0" value={renderedAt} />
      {/* Honeypot: invisible to people and assistive tech, irresistible to bots. */}
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>{t('form.honeypot')}</label>
        <input id={id('website')} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 eyebrow">{t('form.sections.you')}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('form.fields.name')} htmlFor={id('name')} required error={err('name')}>
            <Input
              id={id('name')}
              name="name"
              autoComplete="name"
              required
              maxLength={120}
              placeholder={t('form.placeholders.name')}
              {...aria('name')}
            />
          </Field>
          <Field label={t('form.fields.email')} htmlFor={id('email')} required error={err('email')}>
            <Input
              id={id('email')}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              maxLength={200}
              placeholder={t('form.placeholders.email')}
              {...aria('email')}
            />
          </Field>
          <Field label={t('form.fields.role')} htmlFor={id('role')} required error={err('role')}>
            <Input
              id={id('role')}
              name="role"
              autoComplete="organization-title"
              required
              maxLength={120}
              placeholder={t('form.placeholders.role')}
              {...aria('role')}
            />
          </Field>
          <Field
            label={t('form.fields.phone')}
            htmlFor={id('phone')}
            error={err('phone')}
            aside={<span className="text-label text-subtle">{t('form.optional')}</span>}
          >
            <Input
              id={id('phone')}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={40}
              placeholder={t('form.placeholders.phone')}
              {...aria('phone')}
            />
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 eyebrow">{t('form.sections.company')}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('form.fields.company')} htmlFor={id('company')} required error={err('company')}>
            <Input
              id={id('company')}
              name="company"
              autoComplete="organization"
              required
              maxLength={200}
              placeholder={t('form.placeholders.company')}
              {...aria('company')}
            />
          </Field>
          <Field label={t('form.fields.country')} htmlFor={id('country')} required error={err('country')}>
            <Select
              id={id('country')}
              name="country"
              required
              defaultValue=""
              autoComplete="country"
              {...aria('country')}
            >
              <option value="" disabled>
                {t('form.placeholders.select')}
              </option>
              <optgroup label={t('form.countryGroups.china')}>
                {countries.china.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t('form.countryGroups.eu')}>
                {countries.eu.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t('form.countryGroups.other')}>
                {countries.other.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            </Select>
          </Field>
          <Field
            label={t('form.fields.companySize')}
            htmlFor={id('companySize')}
            aside={<span className="text-label text-subtle">{t('form.optional')}</span>}
          >
            <Select id={id('companySize')} name="companySize" defaultValue="">
              <option value="">{t('form.placeholders.select')}</option>
              {companySizes.map((v) => (
                <option key={v} value={v}>
                  {t(`form.companySize.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={t('form.fields.supplierCount')}
            htmlFor={id('supplierCount')}
            aside={<span className="text-label text-subtle">{t('form.optional')}</span>}
          >
            <Select id={id('supplierCount')} name="supplierCount" defaultValue="">
              <option value="">{t('form.placeholders.select')}</option>
              {supplierCounts.map((v) => (
                <option key={v} value={v}>
                  {t(`form.supplierCount.${v}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 eyebrow">{t('form.sections.needs')}</legend>
        <div role="group" aria-labelledby={id('products-label')} className="flex flex-col gap-2">
          <span id={id('products-label')} className="text-[13px] leading-5 font-medium text-fg">
            {t('form.fields.products')}
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {productOptions.map((p) => (
              <label
                key={p}
                className={cn(
                  'flex min-h-9 cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-1.5 text-[13px] leading-snug text-fg',
                  'transition-colors duration-150 hover:border-strong',
                  'has-[:checked]:border-accent/50 has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
                )}
              >
                <input type="checkbox" name="products" value={p} className="size-3.5 shrink-0 accent-accent" />
                <span>{t(`form.products.${p}`)}</span>
              </label>
            ))}
          </div>
        </div>
        <Field
          label={t('form.fields.message')}
          htmlFor={id('message')}
          error={err('message')}
          aside={<span className="text-label text-subtle">{t('form.optional')}</span>}
        >
          <Textarea
            id={id('message')}
            name="message"
            rows={3}
            maxLength={2000}
            placeholder={t('form.placeholders.message')}
            {...aria('message')}
          />
        </Field>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Checkbox
          id={id('consent')}
          name="consent"
          required
          label={t('form.consent')}
          description={t('form.privacy')}
          {...aria('consent')}
        />
        {err('consent') ? (
          <p id={`${id('consent')}-error`} role="alert" className="pl-6.5 text-label text-danger">
            {err('consent')}
          </p>
        ) : null}
      </div>

      <FormMessage state={state} />

      <div className="flex flex-col gap-3">
        <Button type="submit" size="lg" loading={isPending} className="w-full">
          {isPending ? t('form.submitting') : t(`form.submit.${kind}`)}
          {!isPending ? <ArrowRight aria-hidden /> : null}
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-label text-subtle">
          <Lock className="size-3" aria-hidden />
          {t('noCard')}
        </p>
      </div>
    </form>
  )
}

function SuccessPanel({ kind, onReset }: { kind: Kind; onReset: () => void }) {
  const t = useTranslations('trial')
  const steps = ['s1', 's2', 's3', 's4'] as const
  return (
    <div className="flex flex-col gap-7 p-6 sm:p-8" role="status" aria-live="polite">
      <div className="flex flex-col gap-3">
        <span className="grid size-11 place-items-center rounded-full border border-success/25 bg-success-soft text-success">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <p className="eyebrow">{t('success.eyebrow')}</p>
        <h2 className="display-sm text-balance text-fg">{t(`success.title.${kind}`)}</h2>
        <p className="text-pretty text-muted">{t('success.body')}</p>
      </div>

      <ol className="relative flex flex-col gap-5 pl-7">
        <span className="absolute top-2 bottom-2 left-[7px] w-px bg-border" aria-hidden />
        {steps.map((s, i) => (
          <li key={s} className="relative">
            <span
              className={cn(
                'absolute top-1 -left-7 grid size-[15px] place-items-center rounded-full border bg-surface',
                i === 0 ? 'border-accent' : 'border-strong',
              )}
              aria-hidden
            >
              <span className={cn('size-[7px] rounded-full', i === 0 ? 'bg-accent' : 'bg-transparent')} />
            </span>
            <p className="text-label font-medium text-subtle tabular-nums">{t(`success.steps.${kind}.${s}.when`)}</p>
            <p className="heading-sm text-fg">{t(`success.steps.${kind}.${s}.title`)}</p>
            <p className="text-caption text-muted">{t(`success.steps.${kind}.${s}.body`)}</p>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Link href="/" className={buttonClasses({ variant: 'primary' })}>
          {t('success.home')}
        </Link>
        <Button variant="secondary" onClick={onReset}>
          <RotateCcw aria-hidden />
          {t('success.again')}
        </Button>
      </div>
    </div>
  )
}
