'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, Layers, Loader2, Package } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Mono, Stepper, type StepperStep } from '@/components/ui'
import type { AttrGroup } from '@/domain/datasets'
import type { DataSetVersion, PassportState, ProductForm, Route } from '@/server/db/schema'
import { cn } from '@/lib/cn'
import { createPassportAction, previewCompletenessAction } from '../actions'
import type { PreviewResult } from '../_lib/preview'
import { CompletenessPreview } from '../_components/completeness-preview'
import { APP_TIME_ZONE } from '@/lib/datetime'

export interface WizardProduct {
  id: string
  name: string
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string | null
  form: ProductForm
  route: Route
  defaultDataSet: DataSetVersion
}

export interface WizardUnit {
  id: string
  code: string
  kind: string
  productId: string | null
  quantityT: number | null
  producedAt: string | null
  passport: { id: string; upi: string; state: PassportState } | null
}

export interface WizardHeat {
  id: string
  code: string
  productId: string | null
  producedAt: string | null
  quantityT: number | null
  slabs: number
  units: WizardUnit[]
  passport: { id: string; upi: string; state: PassportState } | null
}

export interface WizardDataSet {
  version: DataSetVersion
  name: string
  summary: string
  total: number
  mandatory: number
  added: number
  addedGroups: AttrGroup[]
}

const LONG_FORMS: ProductForm[] = ['rebar', 'wire_rod', 'section']

export function PassportWizard({
  products,
  heats,
  dataSets,
  initial,
}: {
  products: WizardProduct[]
  heats: WizardHeat[]
  dataSets: WizardDataSet[]
  initial: { productId: string | null; heatId: string | null; unitId: string | null }
}) {
  const t = useTranslations('passports.wizard')
  const tc = useTranslations('common')
  const locale = useLocale()
  const router = useRouter()

  const [step, setStep] = useState(initial.productId ? 1 : 0)
  const [productId, setProductId] = useState<string | null>(initial.productId)
  const product = products.find((p) => p.id === productId) ?? null
  const [dataSet, setDataSet] = useState<DataSetVersion>(product?.defaultDataSet ?? '1.5')
  const [heatId, setHeatId] = useState<string | null>(initial.heatId)
  const [unitId, setUnitId] = useState<string | null>(initial.unitId)
  const [preview, setPreview] = useState<PreviewResult | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [loading, startPreview] = useTransition()
  const [creating, startCreate] = useTransition()

  const productHeats = useMemo(
    () => heats.filter((h) => !productId || !h.productId || h.productId === productId),
    [heats, productId],
  )
  const heat = productHeats.find((h) => h.id === heatId) ?? null
  const isLong = product ? LONG_FORMS.includes(product.form) : false
  const unit = heat?.units.find((u) => u.id === unitId) ?? null
  const wholeHeatSelected = !!heat && unitId === heat.id

  const labels = [t('steps.product'), t('steps.dataSet'), t('steps.batch'), t('steps.completeness'), t('steps.create')]
  const steps: StepperStep[] = labels.map((label, i) => ({
    label,
    state: i < step ? 'done' : i === step ? 'current' : 'todo',
  }))

  const canNext =
    (step === 0 && !!productId) || step === 1 || (step === 2 && !!unitId) || (step === 3 && !!preview) || step === 4

  // Load the completeness preview when entering step 4.
  useEffect(() => {
    if (step !== 3 || !productId || !unitId) return
    setPreview(null)
    setPreviewError(null)
    startPreview(async () => {
      const res = await previewCompletenessAction({ productId, dataSetVersion: dataSet, traceUnitId: unitId })
      if (res.ok && res.data) setPreview(res.data)
      else if (!res.ok) setPreviewError(res.error)
    })
  }, [step, productId, unitId, dataSet])

  const chooseProduct = (id: string) => {
    const p = products.find((x) => x.id === id)
    setProductId(id)
    if (p) setDataSet(p.defaultDataSet)
    if (heat && heat.productId && heat.productId !== id) {
      setHeatId(null)
      setUnitId(null)
    }
  }

  const create = () => {
    if (!productId || !unitId) return
    startCreate(async () => {
      const res = await createPassportAction({ productId, dataSetVersion: dataSet, traceUnitId: unitId })
      if (res.ok && res.data) {
        toast.success(res.message ?? t('create.done'))
        router.push(`/console/passports/${res.data.id}`)
      } else if (!res.ok) {
        toast.error(res.error)
      }
    })
  }

  const fmtDate = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, {
          timeZone: APP_TIME_ZONE,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(new Date(iso))
      : '—'
  const fmtT = (n: number | null) =>
    n === null ? '—' : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(n)} t`

  if (products.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Package}
          title={t('product.emptyTitle')}
          description={t('product.empty')}
          action={
            <Link href="/console/products" className="text-caption font-medium text-accent hover:underline">
              {t('product.goToProducts')}
            </Link>
          }
        />
      </Card>
    )
  }

  return (
    <div className="grid gap-6">
      <Card padded>
        <Stepper steps={steps} label={t('title')} />
      </Card>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* ── 1. Product ─────────────────────────────────────────── */}
          {step === 0 ? (
            <section aria-labelledby="w-product" className="grid gap-4">
              <StepHeading id="w-product" title={t('product.title')} hint={t('product.hint')} />
              <div role="radiogroup" aria-labelledby="w-product" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((p) => {
                  const active = p.id === productId
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => chooseProduct(p.id)}
                      className={cn(
                        'flex flex-col gap-3 rounded-card border bg-surface p-4 text-left transition-colors',
                        active ? 'border-accent ring-2 ring-accent/20' : 'border-border hover:border-strong',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="heading-sm text-fg">{p.name}</span>
                        {active ? <Check aria-hidden className="size-4 shrink-0 text-accent" /> : null}
                      </div>
                      <div className="text-caption text-muted">
                        {p.gradeEn}
                        {p.gradeGb ? ` / ${p.gradeGb}` : ''} · {tc(`forms.${p.form}`)}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="neutral">{tc(`routes.${p.route}`)}</Badge>
                        {p.cnCode ? <Badge tone="neutral">CN {p.cnCode}</Badge> : null}
                        <Badge tone="accent">{tc('dataSets.label', { version: p.defaultDataSet })}</Badge>
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {/* ── 2. Data set ────────────────────────────────────────── */}
          {step === 1 ? (
            <section aria-labelledby="w-dataset" className="grid gap-4">
              <StepHeading id="w-dataset" title={t('dataSet.title')} hint={t('dataSet.hint')} />
              <div role="radiogroup" aria-labelledby="w-dataset" className="grid gap-3 lg:grid-cols-3">
                {dataSets.map((d, i) => {
                  const active = d.version === dataSet
                  const isDefault = product?.defaultDataSet === d.version
                  return (
                    <button
                      key={d.version}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDataSet(d.version)}
                      className={cn(
                        'flex flex-col gap-3 rounded-card border bg-surface p-5 text-left transition-colors',
                        active ? 'border-accent ring-2 ring-accent/20' : 'border-border hover:border-strong',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Layers aria-hidden className="size-4 text-subtle" />
                          <span className="font-mono text-caption text-muted">{d.version}</span>
                        </span>
                        {isDefault ? <Badge tone="accent">{t('dataSet.default')}</Badge> : null}
                      </div>
                      <div className="heading-md text-fg">{d.name}</div>
                      <p className="text-caption text-muted">{d.summary}</p>
                      <dl className="mt-auto grid grid-cols-2 gap-2 border-t border-border pt-3">
                        <div>
                          <dt className="text-label text-subtle">{t('dataSet.attributes')}</dt>
                          <dd className="heading-md tabular-nums">{d.total}</dd>
                        </div>
                        <div>
                          <dt className="text-label text-subtle">{t('dataSet.mandatory')}</dt>
                          <dd className="heading-md tabular-nums">{d.mandatory}</dd>
                        </div>
                      </dl>
                      <div className="text-label text-subtle">
                        {i === 0
                          ? t('dataSet.base')
                          : t('dataSet.adds', { count: d.added, previous: dataSets[i - 1]?.version ?? '' })}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {d.addedGroups.map((g) => (
                          <Badge key={g} tone="neutral">
                            {tc(`groups.${g}`)}
                          </Badge>
                        ))}
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {/* ── 3. Batch ───────────────────────────────────────────── */}
          {step === 2 ? (
            <section aria-labelledby="w-batch" className="grid gap-4">
              <StepHeading
                id="w-batch"
                title={t('batch.title')}
                hint={isLong ? t('batch.hintLong') : t('batch.hint')}
              />
              {productHeats.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={Layers}
                    title={t('batch.noHeats')}
                    description={t('batch.noHeatsHint')}
                    action={
                      <Link href="/console/production" className="text-caption font-medium text-accent hover:underline">
                        {t('batch.goToProduction')}
                      </Link>
                    }
                  />
                </Card>
              ) : (
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                  <Card title={t('batch.heats')} padded={false}>
                    <ul
                      role="listbox"
                      aria-label={t('batch.heats')}
                      className="max-h-[420px] divide-y divide-border overflow-y-auto"
                    >
                      {productHeats.map((h) => {
                        const active = h.id === heatId
                        return (
                          <li key={h.id} role="option" aria-selected={active}>
                            <button
                              type="button"
                              onClick={() => {
                                setHeatId(h.id)
                                setUnitId(h.units.length === 0 ? h.id : null)
                              }}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                                active ? 'bg-accent-soft' : 'hover:bg-surface-2',
                              )}
                            >
                              <span className="flex flex-col">
                                <Mono>{h.code}</Mono>
                                <span className="text-label text-subtle">
                                  {fmtDate(h.producedAt)} · {t('batch.unitsCount', { count: h.units.length })}
                                </span>
                              </span>
                              <span className="text-label text-muted tabular-nums">{fmtT(h.quantityT)}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </Card>
                  <Card title={t('batch.units')} padded={false}>
                    {!heat ? (
                      <p className="px-4 py-6 text-caption text-muted">{t('batch.pickHeat')}</p>
                    ) : (
                      <ul
                        role="listbox"
                        aria-label={t('batch.units')}
                        className="max-h-[420px] divide-y divide-border overflow-y-auto"
                      >
                        {isLong || heat.units.length === 0 ? (
                          <UnitOption
                            active={wholeHeatSelected}
                            disabled={!!heat.passport}
                            onSelect={() => setUnitId(heat.id)}
                            code={heat.code}
                            title={t('batch.wholeHeat')}
                            meta={fmtT(heat.quantityT)}
                            passport={heat.passport}
                            passportLabel={t('batch.hasPassport')}
                          />
                        ) : null}
                        {heat.units.map((u) => (
                          <UnitOption
                            key={u.id}
                            active={u.id === unitId}
                            disabled={!!u.passport}
                            onSelect={() => setUnitId(u.id)}
                            code={u.code}
                            title={tc(`traceKinds.${u.kind}`)}
                            meta={`${fmtT(u.quantityT)} · ${fmtDate(u.producedAt)}`}
                            passport={u.passport}
                            passportLabel={t('batch.hasPassport')}
                          />
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              )}
            </section>
          ) : null}

          {/* ── 4. Completeness ───────────────────────────────────── */}
          {step === 3 ? (
            <section aria-labelledby="w-complete" className="grid gap-4" aria-busy={loading}>
              <StepHeading id="w-complete" title={t('completeness.title')} hint={t('completeness.hint')} />
              {previewError ? (
                <Card>
                  <p className="text-caption text-danger">{previewError}</p>
                </Card>
              ) : !preview ? (
                <Card>
                  <p className="flex items-center gap-2 text-caption text-muted">
                    <Loader2 aria-hidden className="size-4 animate-spin" />
                    {t('completeness.loading')}
                  </p>
                </Card>
              ) : (
                <CompletenessPreview preview={preview} productId={productId} />
              )}
            </section>
          ) : null}

          {/* ── 5. Create ─────────────────────────────────────────── */}
          {step === 4 ? (
            <section aria-labelledby="w-create" className="grid gap-4">
              <StepHeading id="w-create" title={t('create.title')} hint={t('create.hint')} />
              <Card>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Summary label={tc('labels.product')}>
                    {product ? `${product.name} · ${product.gradeEn}` : '—'}
                  </Summary>
                  <Summary label={tc('labels.dataSet')}>
                    {tc('dataSets.label', { version: dataSet })} · {dataSets.find((d) => d.version === dataSet)?.name}
                  </Summary>
                  <Summary label={tc('labels.heatNumber')}>
                    <Mono>{heat?.code ?? '—'}</Mono>
                  </Summary>
                  <Summary label={isLong ? tc('traceKinds.bundle') : tc('labels.coilNumber')}>
                    <Mono>{unit?.code ?? (wholeHeatSelected ? heat?.code : '—')}</Mono>
                  </Summary>
                  {preview ? (
                    <Summary label={t('completeness.title')}>
                      <span className="tabular-nums">{preview.percent}%</span>
                      {preview.missingMandatory.length > 0 ? (
                        <span className="ml-2 text-warning">
                          · {t('completeness.missingCount', { count: preview.missingMandatory.length })}
                        </span>
                      ) : null}
                    </Summary>
                  ) : null}
                </dl>
                <p className="mt-5 text-caption text-muted">{t('create.note')}</p>
              </Card>
            </section>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || creating}>
          <ArrowLeft aria-hidden className="size-4" />
          {tc('actions.back')}
        </Button>
        {step < 4 ? (
          <Button onClick={() => setStep((s) => Math.min(4, s + 1))} disabled={!canNext || (step === 3 && loading)}>
            {tc('actions.next')}
            <ArrowRight aria-hidden className="size-4" />
          </Button>
        ) : (
          <Button onClick={create} loading={creating} disabled={creating || !unitId}>
            {t('create.submit')}
          </Button>
        )}
      </div>
    </div>
  )
}

function StepHeading({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <div>
      <h2 id={id} className="heading-lg text-fg">
        {title}
      </h2>
      <p className="mt-1 text-caption text-muted">{hint}</p>
    </div>
  )
}

function Summary({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-label text-subtle">{label}</dt>
      <dd className="mt-0.5 text-body text-fg">{children}</dd>
    </div>
  )
}

function UnitOption({
  active,
  disabled,
  onSelect,
  code,
  title,
  meta,
  passport,
  passportLabel,
}: {
  active: boolean
  disabled: boolean
  onSelect: () => void
  code: string
  title: string
  meta: string
  passport: { upi: string } | null
  passportLabel: string
}) {
  return (
    <li role="option" aria-selected={active} aria-disabled={disabled}>
      <button
        type="button"
        disabled={disabled}
        onClick={onSelect}
        className={cn(
          'flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
          active ? 'bg-accent-soft' : 'hover:bg-surface-2',
        )}
      >
        <span className="flex min-w-0 flex-col">
          <span className="text-label text-subtle">{title}</span>
          <Mono>{code}</Mono>
          <span className="text-label text-subtle tabular-nums">{meta}</span>
        </span>
        {passport ? (
          <span className="flex flex-col items-end gap-0.5 text-label text-subtle">
            <span>{passportLabel}</span>
            <span className="font-mono">{passport.upi}</span>
          </span>
        ) : active ? (
          <Check aria-hidden className="size-4 text-accent" />
        ) : null}
      </button>
    </li>
  )
}
