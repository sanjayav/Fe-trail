'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, GitBranch, Plus } from 'lucide-react'
import { Badge, Button, Field, FormMessage, Input, Select, Sheet, Stepper, Textarea } from '@/components/ui'
import { DATA_SETS } from '@/domain/datasets'
import { ROUTE_LABELS } from '@/domain/process-templates'
import type { DataSetVersion, ProductForm, Route } from '@/server/db/schema'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/action'
import { createProductAction } from '../actions'
import {
  CN_CODE_RE,
  DATA_SET_OPTIONS,
  PRODUCT_FORMS,
  ROUTES,
  attributeKeysForStep,
  dataSetStats,
  templateStepsFor,
} from '../_lib/catalog'
import { FormIcon } from './form-icon'

interface Family {
  id: string
  name: string
  nameZh: string | null
}

const FORM_ID = 'new-product-form'
const STEP_FIELDS: string[][] = [
  [
    'familyId',
    'newFamilyName',
    'newFamilyNameZh',
    'name',
    'nameZh',
    'gradeEn',
    'gradeGb',
    'standard',
    'cnCode',
    'form',
    'gtin',
    'description',
    'descriptionZh',
  ],
  ['route', 'referencePcf', 'defaultDataSet'],
]

const initial: ActionResult<{ id: string }> = { ok: true }

export function NewProductSheet({ families }: { families: Family[] }) {
  const t = useTranslations('products')
  const locale = useLocale()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [state, action, pending] = useActionState(createProductAction, initial)
  const [familyMode, setFamilyMode] = useState<'existing' | 'new'>(families.length ? 'existing' : 'new')
  const [form, setForm] = useState<ProductForm>('hrc')
  const [route, setRoute] = useState<Route>('bf_bof')
  const [ds, setDs] = useState<DataSetVersion>('1.5')
  const [createMap, setCreateMap] = useState(true)
  const [cnValue, setCnCode] = useState('')
  const [summary, setSummary] = useState<Record<string, string>>({})
  const formRef = useRef<HTMLFormElement>(null)
  const stepRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]

  useEffect(() => {
    if (state.ok && state.data?.id) {
      toast.success(state.message ?? t('wizard.created'))
      setOpen(false)
      router.push(`/console/products/${state.data.id}`)
    } else if (!state.ok && state.fieldErrors) {
      const first = Object.keys(state.fieldErrors)[0]
      const idx = STEP_FIELDS.findIndex((f) => first && f.includes(first))
      if (idx >= 0) setStep(idx)
    }
  }, [state, router, t])

  const fe = state.ok ? undefined : state.fieldErrors
  const cnInvalid = cnValue !== '' && !CN_CODE_RE.test(cnValue)

  function validate(i: number): boolean {
    const el = stepRefs[i]?.current
    if (!el) return true
    const fields = el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input, select, textarea',
    )
    for (const f of fields) {
      if (!f.checkValidity()) {
        f.reportValidity()
        return false
      }
    }
    return true
  }

  function next() {
    if (!validate(step)) return
    if (step === 1 && formRef.current) {
      const fd = new FormData(formRef.current)
      const out: Record<string, string> = {}
      fd.forEach((v, k) => {
        if (typeof v === 'string') out[k] = v
      })
      setSummary(out)
    }
    setStep((s) => Math.min(2, s + 1))
  }

  const steps = [t('wizard.steps.product'), t('wizard.steps.route'), t('wizard.steps.review')].map((label, i) => ({
    label,
    state: (i < step ? 'done' : i === step ? 'current' : 'todo') as 'done' | 'current' | 'todo',
  }))
  const previewSteps = templateStepsFor(route, form)
  const familyLabel =
    summary.familyId && familyMode === 'existing'
      ? (() => {
          const f = families.find((x) => x.id === summary.familyId)
          return f ? pick(locale, f.name, f.nameZh) : '—'
        })()
      : summary.newFamilyName || '—'

  return (
    <>
      <Button
        onClick={() => {
          setStep(0)
          setOpen(true)
        }}
      >
        <Plus className="size-4" aria-hidden />
        {t('actions.new')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={t('wizard.title')}
        description={t('wizard.description')}
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <Button variant="ghost" type="button" onClick={() => (step === 0 ? setOpen(false) : setStep(step - 1))}>
              {step === 0 ? (
                t('actions.cancel')
              ) : (
                <>
                  <ArrowLeft className="size-4" aria-hidden />
                  {t('actions.back')}
                </>
              )}
            </Button>
            {step < 2 ? (
              <Button type="button" onClick={next}>
                {t('actions.next')}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            ) : (
              <Button type="submit" form={FORM_ID} loading={pending}>
                <Check className="size-4" aria-hidden />
                {t('wizard.create')}
              </Button>
            )}
          </div>
        }
      >
        <div className="mb-6">
          <Stepper steps={steps} />
        </div>
        <form id={FORM_ID} ref={formRef} action={action} className="flex flex-col gap-6" noValidate={step === 2}>
          {/* ── Step 1: product identity ─────────────────────────────── */}
          <div ref={stepRefs[0]} hidden={step !== 0} className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-fg">{t('fields.family')}</legend>
              {families.length > 0 && (
                <div className="inline-flex w-fit rounded-md border border-border bg-surface-2 p-0.5 text-sm">
                  {(['existing', 'new'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFamilyMode(m)}
                      aria-pressed={familyMode === m}
                      className={cn(
                        'rounded-[6px] px-3 py-1 transition-colors',
                        familyMode === m ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
                      )}
                    >
                      {t(`wizard.family.${m}`)}
                    </button>
                  ))}
                </div>
              )}
              {familyMode === 'existing' && families.length > 0 ? (
                <Select name="familyId" aria-label={t('fields.family')} defaultValue={families[0]?.id}>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {pick(locale, f.name, f.nameZh)}
                    </option>
                  ))}
                </Select>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input type="hidden" name="familyId" value="" />
                  <Field label={t('fields.familyName')} htmlFor="np-fam">
                    <Input
                      id="np-fam"
                      name="newFamilyName"
                      placeholder={t('placeholders.familyName')}
                      maxLength={120}
                    />
                  </Field>
                  <Field label={t('fields.familyNameZh')} htmlFor="np-fam-zh">
                    <Input
                      id="np-fam-zh"
                      name="newFamilyNameZh"
                      placeholder={t('placeholders.familyNameZh')}
                      maxLength={120}
                      lang="zh-CN"
                    />
                  </Field>
                </div>
              )}
            </fieldset>

            <div>
              <p className="mb-2 text-sm font-medium text-fg">{t('fields.form')}</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="radiogroup" aria-label={t('fields.form')}>
                {PRODUCT_FORMS.map((f) => (
                  <label
                    key={f}
                    className={cn(
                      'flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center text-xs transition-colors',
                      'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]',
                      form === f
                        ? 'border-accent bg-accent-soft text-fg'
                        : 'hover:border-border-strong border-border text-muted',
                    )}
                  >
                    <input
                      type="radio"
                      name="form"
                      value={f}
                      checked={form === f}
                      onChange={() => setForm(f)}
                      className="sr-only"
                    />
                    <FormIcon form={f} className={cn('size-9', form === f ? 'text-accent' : 'text-subtle')} />
                    <span className="leading-tight">{t(`forms.${f}`)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t('fields.name')} htmlFor="np-name" required error={fe?.name}>
                <Input
                  id="np-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder={t('placeholders.name')}
                />
              </Field>
              <Field label={t('fields.nameZh')} htmlFor="np-name-zh" error={fe?.nameZh}>
                <Input
                  id="np-name-zh"
                  name="nameZh"
                  maxLength={160}
                  lang="zh-CN"
                  placeholder={t('placeholders.nameZh')}
                />
              </Field>
              <Field
                label={t('fields.gradeEn')}
                htmlFor="np-grade"
                required
                hint={t('hints.gradeEn')}
                error={fe?.gradeEn}
              >
                <Input
                  id="np-grade"
                  name="gradeEn"
                  required
                  maxLength={60}
                  placeholder="S355JR"
                  className="font-mono"
                />
              </Field>
              <Field label={t('fields.gradeGb')} htmlFor="np-grade-gb" hint={t('hints.gradeGb')} error={fe?.gradeGb}>
                <Input id="np-grade-gb" name="gradeGb" maxLength={60} placeholder="Q355B" className="font-mono" />
              </Field>
              <Field label={t('fields.standard')} htmlFor="np-std" error={fe?.standard}>
                <Input id="np-std" name="standard" maxLength={120} placeholder="EN 10025-2 / GB/T 1591" />
              </Field>
              <Field
                label={t('fields.cnCode')}
                htmlFor="np-cn"
                required
                hint={t('hints.cnCode')}
                error={fe?.cnCode ?? (cnInvalid ? t('errors.cnCode') : undefined)}
              >
                <Input
                  id="np-cn"
                  name="cnCode"
                  required
                  inputMode="numeric"
                  pattern="\d{4,8}"
                  maxLength={8}
                  value={cnValue}
                  onChange={(e) => setCnCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="7208"
                  aria-invalid={cnInvalid}
                  className="font-mono tabular-nums"
                />
              </Field>
              <Field label={t('fields.gtin')} htmlFor="np-gtin" hint={t('hints.gtin')} error={fe?.gtin}>
                <Input
                  id="np-gtin"
                  name="gtin"
                  inputMode="numeric"
                  pattern="\d{8,14}"
                  maxLength={14}
                  className="font-mono tabular-nums"
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t('fields.description')} htmlFor="np-desc">
                <Textarea id="np-desc" name="description" rows={3} maxLength={2000} />
              </Field>
              <Field label={t('fields.descriptionZh')} htmlFor="np-desc-zh">
                <Textarea id="np-desc-zh" name="descriptionZh" rows={3} maxLength={2000} lang="zh-CN" />
              </Field>
            </div>
          </div>

          {/* ── Step 2: route, PCF, data set, process map ─────────────── */}
          <div ref={stepRefs[1]} hidden={step !== 1} className="flex flex-col gap-6">
            <div>
              <p className="mb-2 text-sm font-medium text-fg">{t('fields.route')}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('fields.route')}>
                {ROUTES.map((r) => (
                  <label
                    key={r}
                    className={cn(
                      'cursor-pointer rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]',
                      route === r ? 'border-accent bg-accent-soft' : 'hover:border-border-strong border-border',
                    )}
                  >
                    <input
                      type="radio"
                      name="route"
                      value={r}
                      checked={route === r}
                      onChange={() => setRoute(r)}
                      className="sr-only"
                    />
                    <span className="block text-sm font-medium text-fg">
                      {pick(locale, ROUTE_LABELS[r].en, ROUTE_LABELS[r].zh)}
                    </span>
                    <span className="block text-xs text-muted">{t(`routeHints.${r}`)}</span>
                  </label>
                ))}
              </div>
            </div>

            <Field
              label={t('fields.referencePcf')}
              htmlFor="np-pcf"
              hint={t('hints.referencePcf')}
              error={fe?.referencePcf}
            >
              <div className="flex items-center gap-2">
                <Input
                  id="np-pcf"
                  name="referencePcf"
                  type="number"
                  step="0.01"
                  min="0"
                  max="50"
                  inputMode="decimal"
                  className="max-w-40 tabular-nums"
                />
                <span className="text-sm text-muted">t CO₂e / t</span>
              </div>
            </Field>

            <div>
              <p className="mb-1 text-sm font-medium text-fg">{t('fields.dataSet')}</p>
              <p className="mb-3 text-sm text-muted">{t('wizard.dataSetIntro')}</p>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('fields.dataSet')}>
                {DATA_SET_OPTIONS.map((v) => {
                  const d = DATA_SETS[v]
                  const st = dataSetStats(v)
                  const active = ds === v
                  return (
                    <label
                      key={v}
                      className={cn(
                        'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]',
                        active ? 'border-accent bg-accent-soft' : 'hover:border-border-strong border-border',
                      )}
                    >
                      <input
                        type="radio"
                        name="defaultDataSet"
                        value={v}
                        checked={active}
                        onChange={() => setDs(v)}
                        className="sr-only"
                      />
                      <span
                        className={cn(
                          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md border font-mono text-sm tabular-nums',
                          active ? 'border-accent text-accent' : 'border-border text-muted',
                        )}
                      >
                        {v}
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                          {pick(locale, d.name, d.nameZh)}
                          {v === '1.5' && <Badge tone="accent">{t('wizard.recommended')}</Badge>}
                        </span>
                        <span className="text-sm text-muted">{pick(locale, d.summary, d.summaryZh)}</span>
                        <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-subtle tabular-nums">
                          <span>{t('dataSet.attributesCount', { n: st.total })}</span>
                          <span>{t('dataSet.mandatoryCount', { n: st.mandatory })}</span>
                          {v !== '1.0' && <span>{t('dataSet.addedCount', { n: st.added })}</span>}
                          <span>
                            {t('tiers.public')} {st.byTier.public} · {t('tiers.legitimate')} {st.byTier.legitimate} ·{' '}
                            {t('tiers.authority')} {st.byTier.authority}
                          </span>
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-2 p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="createProcessMap"
                  checked={createMap}
                  onChange={(e) => setCreateMap(e.target.checked)}
                  className="mt-0.5 size-4 accent-[var(--accent)]"
                />
                <span>
                  <span className="flex items-center gap-2 text-sm font-medium text-fg">
                    <GitBranch className="size-4 text-muted" aria-hidden />
                    {t('wizard.createMap')}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{t('wizard.createMapHint')}</span>
                </span>
              </label>
              {createMap && (
                <ol className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
                  {previewSteps.map((s, i) => (
                    <li key={`${s.key}-${i}`} className="flex items-center gap-1.5">
                      <span className="rounded-md border border-border bg-surface px-2 py-1 text-fg">
                        {pick(locale, s.name, s.nameZh)}
                        <span className="ml-1.5 text-subtle tabular-nums">
                          {attributeKeysForStep(s.key, ds).length}
                        </span>
                      </span>
                      {i < previewSteps.length - 1 && <ArrowRight className="size-3 text-subtle" aria-hidden />}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* ── Step 3: review ───────────────────────────────────────── */}
          <div ref={stepRefs[2]} hidden={step !== 2} className="flex flex-col gap-5">
            <div className="flex items-center gap-4 rounded-lg border border-border bg-surface-2 p-4">
              <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-surface text-accent">
                <FormIcon form={form} className="size-12" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-medium text-fg">{pick(locale, summary.name, summary.nameZh)}</p>
                <p className="font-mono text-sm text-muted">
                  {summary.gradeEn}
                  {summary.gradeGb ? ` / ${summary.gradeGb}` : ''}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Summary label={t('fields.family')} value={familyLabel} />
              <Summary label={t('fields.form')} value={t(`forms.${form}`)} />
              <Summary label={t('fields.route')} value={pick(locale, ROUTE_LABELS[route].en, ROUTE_LABELS[route].zh)} />
              <Summary label={t('fields.cnCode')} value={summary.cnCode} mono />
              <Summary label={t('fields.standard')} value={summary.standard} />
              <Summary label={t('fields.gtin')} value={summary.gtin} mono />
              <Summary
                label={t('fields.referencePcf')}
                value={summary.referencePcf ? `${summary.referencePcf} t CO₂e/t` : ''}
              />
              <Summary
                label={t('fields.dataSet')}
                value={`${ds} · ${pick(locale, DATA_SETS[ds].name, DATA_SETS[ds].nameZh)}`}
              />
              <Summary
                label={t('wizard.processMap')}
                value={createMap ? t('wizard.mapSteps', { n: previewSteps.length }) : t('wizard.mapLater')}
              />
            </dl>
            {!state.ok && <FormMessage state={state} />}
          </div>
        </form>
      </Sheet>
    </>
  )
}

function Summary({ label, value, mono }: { label: string; value: string | undefined; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border pb-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn('text-fg', mono && 'font-mono tabular-nums')}>{value || '—'}</dd>
    </div>
  )
}
