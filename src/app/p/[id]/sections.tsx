/**
 * Public passport sections — Server Components only (no 'use client').
 * Everything here paints without JavaScript.
 */
import type { ReactNode } from 'react'
import {
  BadgeCheck,
  ClipboardCheck,
  Factory,
  Mountain,
  FileText,
  Fingerprint,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { HRC_CLASS_THRESHOLDS, GROUP_LABELS, type AttrGroup } from '@/domain/datasets'
import type { PassportAttribute, PassportBody } from '@/domain/passport-body'
import type { AppLocale } from '@/i18n/config'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { PassportView, PT } from '../i18n'
import { asNumber, attrLabel, countryName, fmtAttr, fmtDate, fmtDateTime, fmtNumber } from './format'

export interface SectionCtx {
  t: PT
  locale: AppLocale
  body: PassportBody
  view: PassportView
  /** attribute is in the data set AND visible in the current view */
  visible: (key: string) => boolean
  /** attribute exists in the body but is hidden by the current view */
  hiddenTier: (key: string) => 'legitimate' | 'authority' | null
  href: (patch: { view?: PassportView; lang?: AppLocale }) => string
  /** Link to a view: the view itself when this reader may see it, otherwise sign-in with a return path. */
  viewHref: (view: PassportView) => string
}

// ─── Primitives ──────────────────────────────────────────────────────────────

export function Section({
  id,
  title,
  subtitle,
  aside,
  children,
  className,
}: {
  id: string
  title: string
  subtitle?: string
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className={cn('pp-section break-inside-avoid pt-12 sm:pt-16', className)}
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2
            id={`${id}-h`}
            className="flex items-center gap-2.5 text-[21px] leading-7 font-semibold tracking-[-0.02em] text-fg sm:text-[23px]"
          >
            <span aria-hidden className="h-5 w-1 rounded-full bg-[var(--brand)]" />
            {title}
          </h2>
          {subtitle ? <p className="mt-1 pl-[14px] text-caption text-muted">{subtitle}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono text-[0.92em] tracking-normal break-all', className)}>{children}</span>
}

const VERIFICATION_ICON = {
  third_party_verified: BadgeCheck,
  reviewed: ClipboardCheck,
  self_declared: UserCheck,
  unverified: ShieldAlert,
  rejected: ShieldAlert,
} as const

export function Provenance({
  attr,
  ctx,
  compact,
}: {
  attr: PassportAttribute | undefined
  ctx: SectionCtx
  compact?: boolean
}) {
  if (!attr) return null
  const Icon = VERIFICATION_ICON[attr.verification] ?? ShieldAlert
  const strong = attr.verification === 'third_party_verified' || attr.verification === 'reviewed'
  return (
    <span className={cn('inline-flex items-center gap-1 text-label', strong ? 'text-success' : 'text-subtle')}>
      <Icon aria-hidden size={13} strokeWidth={2} />
      <span>{ctx.t(`verification.${attr.verification}`)}</span>
      {compact ? null : <span className="text-subtle">· {ctx.t(`source.${attr.source}`)}</span>}
    </span>
  )
}

export function Locked({
  tier,
  ctx,
  className,
}: {
  tier: 'legitimate' | 'authority'
  ctx: SectionCtx
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-dashed border-strong bg-surface-2 px-4 py-3 text-caption text-muted',
        className,
      )}
    >
      <Lock aria-hidden size={15} className="shrink-0 text-subtle" />
      <span>{ctx.t(`locked.${tier}`)}</span>
      <a
        href={ctx.viewHref(tier === 'legitimate' ? 'customer' : 'authority')}
        className="font-medium text-[var(--brand-ink)] underline decoration-1 underline-offset-4 print:hidden"
      >
        {ctx.t('locked.preview')}
      </a>
    </div>
  )
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface p-5 shadow-[var(--highlight),var(--elev-sm)] sm:p-6 print:shadow-none',
        className,
      )}
    >
      {children}
    </div>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <div className="text-label font-medium text-subtle">{children}</div>
}

// ─── Carbon ──────────────────────────────────────────────────────────────────

const CLASS_TINT = [44, 34, 26, 19, 13] as const

export function CarbonSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const pcfAttr = body.attributes['carbon.pcf']
  const pcf = ctx.visible('carbon.pcf') ? asNumber(pcfAttr?.value) : null
  const clsAttr = body.attributes['carbon.performance_class']
  const cls = ctx.visible('carbon.performance_class') && typeof clsAttr?.value === 'string' ? clsAttr.value : null
  const method = ctx.visible('carbon.method')
    ? fmtAttr('carbon.method', body.attributes['carbon.method'], locale, t)
    : null
  const energy = ctx.visible('carbon.energy_mix') ? asNumber(body.attributes['carbon.energy_mix']?.value) : null

  const scopeKeys = ['carbon.scope1', 'carbon.scope2', 'carbon.scope3_upstream'] as const
  const scopeLabels = ['carbon.scope1', 'carbon.scope2', 'carbon.scope3'] as const
  const hasScopes = scopeKeys.some((k) => k in body.attributes)

  return (
    <Section id="carbon" title={t('carbon.title')} subtitle={t('carbon.pcfLabel')}>
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Card className="flex flex-col gap-6">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-serif text-[64px] leading-none font-light tracking-[-0.03em] tabular-nums sm:text-[80px]">
                {pcf === null ? '—' : fmtNumber(locale, pcf, 2, 2)}
              </span>
              <span className="text-caption text-muted">{t('carbon.unit')}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Provenance attr={pcfAttr} ctx={ctx} />
              {method && method !== '—' ? (
                <span className="text-label text-subtle">
                  {t('carbon.method')}: <span className="text-muted">{method}</span>
                </span>
              ) : null}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <Label>{t('carbon.classTitle')}</Label>
              {cls ? (
                <span className="heading-sm text-[var(--brand-ink)]">{t('carbon.classLabel', { cls })}</span>
              ) : null}
            </div>
            <ol className="flex flex-col gap-1" aria-label={t('carbon.classTitle')}>
              {HRC_CLASS_THRESHOLDS.map((c, i) => {
                const active = c.cls === cls
                const prevMax = HRC_CLASS_THRESHOLDS[i - 1]?.max ?? 0
                const range = Number.isFinite(c.max)
                  ? t('carbon.threshold', { max: fmtNumber(locale, c.max, 1) })
                  : t('carbon.thresholdLast', { min: fmtNumber(locale, prevMax, 1) })
                return (
                  <li key={c.cls} className="flex items-center gap-3" aria-current={active ? 'true' : undefined}>
                    {/* EU-label arrow: grows from A to E */}
                    <span
                      className={cn(
                        'flex items-center justify-between pr-4 pl-2.5 font-semibold tabular-nums [clip-path:polygon(0_0,calc(100%-11px)_0,100%_50%,calc(100%-11px)_100%,0_100%)]',
                        active ? 'h-8 text-[15px] text-[var(--on-brand)]' : 'h-6 text-[12.5px] text-fg',
                      )}
                      style={{
                        width: `${46 + i * 12}%`,
                        background: active
                          ? 'linear-gradient(90deg, var(--brand), color-mix(in oklab, var(--brand) 80%, var(--fg)))'
                          : `color-mix(in oklab, var(--brand) ${CLASS_TINT[i] ?? 12}%, var(--surface-2))`,
                      }}
                    >
                      <span>{c.cls}</span>
                      <span className={cn('text-[11px] font-medium', active ? 'opacity-90' : 'text-muted')}>
                        {range}
                      </span>
                    </span>
                    {active && pcf !== null ? (
                      <span className="relative inline-flex h-8 items-center rounded-[6px] bg-fg pr-2.5 pl-2 text-[13px] font-semibold text-canvas tabular-nums before:absolute before:top-1/2 before:-left-1.5 before:size-3 before:-translate-y-1/2 before:rotate-45 before:rounded-[2px] before:bg-fg">
                        <span className="relative">{fmtNumber(locale, pcf, 2, 2)}</span>
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ol>
            <p className="mt-3 text-label text-subtle">{t('carbon.classNote')}</p>
          </div>

          {energy !== null || hasScopes ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-4">
              {energy !== null ? (
                <div>
                  <dt className="text-label text-subtle">{t('carbon.energyMix')}</dt>
                  <dd className="mt-0.5 heading-sm tabular-nums">{fmtNumber(locale, energy, 1)}%</dd>
                </div>
              ) : null}
              {scopeKeys.map((k, i) =>
                k in body.attributes ? (
                  <div key={k}>
                    <dt className="text-label text-subtle">{t(scopeLabels[i] ?? k)}</dt>
                    <dd className="mt-0.5 heading-sm tabular-nums">
                      {ctx.visible(k) ? (
                        fmtAttr(k, body.attributes[k], locale, t)
                      ) : (
                        <Lock aria-label={t('locked.legitimate')} size={13} className="text-subtle" />
                      )}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          ) : null}
        </Card>

        <CbamCard ctx={ctx} />
      </div>
    </Section>
  )
}

function CbamCard({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const keys = ['cbam.direct_see', 'cbam.indirect_see', 'cbam.precursor_see'] as const
  const present = keys.some((k) => k in body.attributes)
  const hidden = ctx.hiddenTier('cbam.direct_see') ?? ctx.hiddenTier('cbam.precursor_see')
  const parts = [
    { key: keys[0], label: t('carbon.direct'), tint: 100, v: asNumber(body.attributes[keys[0]]?.value) },
    { key: keys[1], label: t('carbon.indirect'), tint: 62, v: asNumber(body.attributes[keys[1]]?.value) },
    { key: keys[2], label: t('carbon.precursor'), tint: 32, v: asNumber(body.attributes[keys[2]]?.value) },
  ]
  const total = parts.reduce((s, p) => s + (p.v ?? 0), 0)
  const basis = body.attributes['cbam.value_basis']?.value
  const installation = body.attributes['cbam.installation_id']?.value ?? body.trace.site?.cbamInstallationId ?? null

  return (
    <Card className="flex flex-col gap-5">
      <div>
        <h3 className="heading-md">{t('carbon.cbamTitle')}</h3>
        <p className="mt-1 text-label text-subtle">{t('carbon.cbamSubtitle')}</p>
      </div>
      {!present ? (
        <p className="text-caption text-muted">{t('carbon.notDeclared')}</p>
      ) : hidden ? (
        <Locked tier={hidden} ctx={ctx} />
      ) : (
        <>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="kpi">{fmtNumber(locale, total, 2, 2)}</span>
              <span className="text-label text-muted">t CO₂e/t · {t('carbon.total')}</span>
            </div>
            <div className="mt-3 flex h-3.5 w-full gap-[3px] overflow-hidden rounded-full bg-sunken" aria-hidden>
              {total > 0
                ? parts.map((p) =>
                    p.v ? (
                      <span
                        key={p.key}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                        style={{
                          width: `${(p.v / total) * 100}%`,
                          background: `color-mix(in oklab, var(--brand) ${p.tint}%, var(--surface-2))`,
                        }}
                      />
                    ) : null,
                  )
                : null}
            </div>
          </div>
          <dl className="grid gap-2.5">
            {parts.map((p) => (
              <div key={p.key} className="flex items-center justify-between gap-3 text-caption">
                <dt className="flex items-center gap-2 text-muted">
                  <span
                    aria-hidden
                    className="size-2.5 rounded-[2px]"
                    style={{ background: `color-mix(in oklab, var(--brand) ${p.tint}%, var(--surface-2))` }}
                  />
                  {p.label}
                </dt>
                <dd className="text-fg tabular-nums">{p.v === null ? '—' : `${fmtNumber(locale, p.v, 3)} t CO₂e/t`}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-label">
            {installation ? (
              <span className="text-subtle">
                {t('carbon.installation')}: <Mono className="text-muted">{String(installation)}</Mono>
              </span>
            ) : null}
            {basis === 'actual' || basis === 'default' ? (
              <span className="text-subtle">
                {t('carbon.basis')}:{' '}
                <span className="text-muted">
                  {t(basis === 'actual' ? 'carbon.basisActual' : 'carbon.basisDefault')}
                </span>
              </span>
            ) : null}
            <Provenance attr={body.attributes['cbam.direct_see']} ctx={ctx} compact />
          </div>
        </>
      )}
    </Card>
  )
}

// ─── Recycled content ────────────────────────────────────────────────────────

export function RecycledSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const totalAttr = body.attributes['circularity.recycled_content']
  const total = ctx.visible('circularity.recycled_content') ? asNumber(totalAttr?.value) : null
  const preAttr = body.attributes['circularity.pre_consumer']
  const postAttr = body.attributes['circularity.post_consumer']
  const splitPresent = !!preAttr || !!postAttr
  const splitHidden = ctx.hiddenTier('circularity.pre_consumer')
  const pre = asNumber(preAttr?.value)
  const post = asNumber(postAttr?.value)
  const soc = ctx.visible('chemistry.soc')
    ? fmtAttr('chemistry.soc', body.attributes['chemistry.soc'], locale, t)
    : null
  const eol = ctx.visible('circularity.end_of_life')
    ? fmtAttr('circularity.end_of_life', body.attributes['circularity.end_of_life'], locale, t)
    : null

  return (
    <Section id="recycled" title={t('recycled.title')}>
      <Card className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center">
        <div>
          <Label>{t('recycled.total')}</Label>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="font-serif text-[56px] leading-none font-light tracking-[-0.03em] tabular-nums">
              {total === null ? '—' : fmtNumber(locale, total, 1)}
            </span>
            {total === null ? null : <span className="heading-md text-muted">%</span>}
          </div>
          <div className="mt-3">
            <Provenance attr={totalAttr} ctx={ctx} />
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-sunken" aria-hidden>
            {splitPresent && !splitHidden ? (
              <>
                <span className="h-full" style={{ width: `${Math.min(100, pre ?? 0)}%`, background: 'var(--brand)' }} />
                <span
                  className="h-full"
                  style={{
                    width: `${Math.min(100, post ?? 0)}%`,
                    background: 'color-mix(in oklab, var(--brand) 50%, var(--surface-2))',
                  }}
                />
              </>
            ) : (
              <span className="h-full" style={{ width: `${Math.min(100, total ?? 0)}%`, background: 'var(--brand)' }} />
            )}
          </div>
          {splitPresent ? (
            splitHidden ? (
              <Locked tier={splitHidden} ctx={ctx} />
            ) : (
              <dl className="grid grid-cols-3 gap-3 text-caption">
                <div>
                  <dt className="text-label text-subtle">{t('recycled.pre')}</dt>
                  <dd className="tabular-nums">{pre === null ? '—' : `${fmtNumber(locale, pre, 1)}%`}</dd>
                </div>
                <div>
                  <dt className="text-label text-subtle">{t('recycled.post')}</dt>
                  <dd className="tabular-nums">{post === null ? '—' : `${fmtNumber(locale, post, 1)}%`}</dd>
                </div>
                <div>
                  <dt className="text-label text-subtle">{t('recycled.virgin')}</dt>
                  <dd className="tabular-nums">
                    {total === null ? '—' : `${fmtNumber(locale, Math.max(0, 100 - total), 1)}%`}
                  </dd>
                </div>
              </dl>
            )
          ) : null}
          {soc && soc !== '—' ? (
            <p className="text-caption text-muted">
              <span className="text-subtle">{t('recycled.soc')}: </span>
              {soc}
            </p>
          ) : null}
          {eol && eol !== '—' ? (
            <p className="text-caption text-muted">
              <span className="text-subtle">{t('recycled.eol')}: </span>
              {eol}
            </p>
          ) : null}
        </div>
      </Card>
    </Section>
  )
}

// ─── Mill certificate (chemistry + mechanical) ───────────────────────────────

const CHEM_KEYS: { key: string; symbol: string }[] = [
  { key: 'chemistry.c', symbol: 'C' },
  { key: 'chemistry.mn', symbol: 'Mn' },
  { key: 'chemistry.si', symbol: 'Si' },
  { key: 'chemistry.p', symbol: 'P' },
  { key: 'chemistry.s', symbol: 'S' },
  { key: 'chemistry.cu', symbol: 'Cu' },
  { key: 'chemistry.cev', symbol: 'CEV' },
]
const MECH_KEYS = ['mechanical.yield', 'mechanical.tensile', 'mechanical.elongation'] as const

export function MillCertificateSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const chem = CHEM_KEYS.filter((c) => c.key in body.attributes)
  const mech = MECH_KEYS.filter((k) => k in body.attributes)
  if (chem.length === 0 && mech.length === 0) return null
  const chemHidden = chem[0] ? ctx.hiddenTier(chem[0].key) : null
  const mechHidden = mech[0] ? ctx.hiddenTier(mech[0]) : null
  const mtc = body.attributes['certificates.mtc']
  const mtcHidden = ctx.hiddenTier('certificates.mtc')
  const heat = body.trace.heat

  return (
    <Section
      id="mtc"
      title={t('mtc.title')}
      subtitle={heat ? `${t('hero.heat')} ${heat}` : undefined}
      aside={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-label text-muted">
          <FileText aria-hidden size={13} />
          {t('mtc.badge')}
        </span>
      }
    >
      <div className="grid gap-4">
        {chem.length > 0 ? (
          <Card className="p-0 sm:p-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 sm:px-6">
              <h3 className="heading-md">{t('chemistry.title')}</h3>
              <span className="text-label text-subtle">{t('chemistry.subtitle')}</span>
            </div>
            {chemHidden ? (
              <div className="p-5 sm:px-6">
                <Locked tier={chemHidden} ctx={ctx} />
              </div>
            ) : (
              <div className="overflow-x-auto px-5 pt-4 pb-5 sm:px-6">
                <table className="w-full min-w-[420px] border-collapse text-caption">
                  <caption className="sr-only">{t('chemistry.title')}</caption>
                  <thead>
                    <tr className="border-b border-strong">
                      <th scope="col" className="py-2 pr-3 text-left text-label font-medium text-subtle">
                        {t('chemistry.element')}
                      </th>
                      {chem.map((c) => (
                        <th
                          key={c.key}
                          scope="col"
                          className="px-2 py-2 text-right font-mono text-label font-medium text-muted"
                        >
                          {c.symbol}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row" className="py-2.5 pr-3 text-left text-label font-medium text-subtle">
                        {t('chemistry.value')}
                      </th>
                      {chem.map((c) => {
                        const n = asNumber(body.attributes[c.key]?.value)
                        return (
                          <td key={c.key} className="px-2 py-2.5 text-right text-fg tabular-nums">
                            {n === null
                              ? fmtAttr(c.key, body.attributes[c.key], locale, t)
                              : fmtNumber(locale, n, 3, c.symbol === 'CEV' ? 2 : 3)}
                          </td>
                        )
                      })}
                    </tr>
                  </tbody>
                </table>
                <div className="mt-3">
                  <Provenance attr={body.attributes[chem[0]?.key ?? '']} ctx={ctx} />
                </div>
              </div>
            )}
          </Card>
        ) : null}

        {mech.length > 0 ? (
          <Card className="p-0 sm:p-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 sm:px-6">
              <h3 className="heading-md">{t('mechanical.title')}</h3>
              <span className="text-label text-subtle">{t('mechanical.subtitle')}</span>
            </div>
            {mechHidden ? (
              <div className="p-5 sm:px-6">
                <Locked tier={mechHidden} ctx={ctx} />
              </div>
            ) : (
              <div className="px-5 pt-2 pb-4 sm:px-6">
                <table className="w-full border-collapse text-caption">
                  <caption className="sr-only">{t('mechanical.title')}</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">{t('mechanical.property')}</th>
                      <th scope="col">{t('mechanical.value')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mech.map((k) => (
                      <tr key={k} className="border-b border-border last:border-0">
                        <th scope="row" className="py-2.5 pr-3 text-left font-normal text-muted">
                          {attrLabel(k, locale)}
                        </th>
                        <td className="py-2.5 text-right text-fg tabular-nums">
                          {fmtAttr(k, body.attributes[k], locale, t)}
                        </td>
                        <td className="hidden py-2.5 pl-4 text-right sm:table-cell">
                          <Provenance attr={body.attributes[k]} ctx={ctx} compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ) : null}

        {mtc ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border bg-surface-2 px-4 py-3 text-caption">
            <FileText aria-hidden size={16} className="text-subtle" />
            {mtcHidden ? (
              <span className="text-muted">{t(`locked.${mtcHidden}`)}</span>
            ) : (
              <>
                <span className="text-fg">{fmtAttr('certificates.mtc', mtc, locale, t)}</span>
                <span className="text-subtle">{t('mtc.onRequest')}</span>
                <Provenance attr={mtc} ctx={ctx} compact />
              </>
            )}
          </div>
        ) : null}
      </div>
    </Section>
  )
}

// ─── Identity ────────────────────────────────────────────────────────────────

const IDENTITY_KEYS = [
  'identity.upi',
  'identity.model_id',
  'product.grade',
  'product.standard',
  'product.form',
  'identity.cn_code',
  'identity.operator_id',
  'identity.facility_id',
  'identity.heat_number',
  'origin.route',
  'origin.country',
  'origin.melt_pour_country',
  'origin.manufacturing_date',
  'identity.upstream_dpp',
] as const
const MONO_KEYS = new Set([
  'identity.upi',
  'identity.operator_id',
  'identity.facility_id',
  'identity.heat_number',
  'identity.cn_code',
  'identity.upstream_dpp',
])

export function IdentitySection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const keys = IDENTITY_KEYS.filter((k) => k in body.attributes)
  if (keys.length === 0) return null
  return (
    <Section id="identity" title={t('identity.title')} subtitle={t('identity.subtitle')}>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {keys.map((k) => {
          const hidden = ctx.hiddenTier(k)
          const value = fmtAttr(k, body.attributes[k], locale, t)
          return (
            <div key={k} className="flex flex-col gap-0.5 border-b border-border py-3">
              <dt className="text-label text-subtle">{attrLabel(k, locale)}</dt>
              <dd className="text-body text-fg">
                {hidden ? (
                  <span className="inline-flex items-center gap-1.5 text-caption text-subtle">
                    <Lock aria-hidden size={13} />
                    {t(`locked.${hidden}`)}
                  </span>
                ) : MONO_KEYS.has(k) ? (
                  <Mono>{value}</Mono>
                ) : (
                  value
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </Section>
  )
}

// ─── Origin trail ────────────────────────────────────────────────────────────

export function OriginSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const steps = body.trail
  const unitCode = body.trace.coil ?? body.trace.heat
  const unitLabel =
    body.trace.unitKind === 'bundle' ? t('hero.bundle') : body.trace.coil ? t('hero.coil') : t('hero.heat')
  const fnLabel = (key: string, fallback: string) => {
    const s = t(`functions.${key}`)
    return s === `functions.${key}` ? fallback : s
  }
  const origin = ctx.visible('origin.country')
    ? fmtAttr('origin.country', body.attributes['origin.country'], locale, t)
    : null
  const meltPour = ctx.visible('origin.melt_pour_country')
    ? fmtAttr('origin.melt_pour_country', body.attributes['origin.melt_pour_country'], locale, t)
    : null

  return (
    <Section id="origin" title={t('origin.title')} subtitle={t('origin.subtitle')}>
      {origin || meltPour ? (
        <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3">
          {origin ? (
            <div>
              <dt className="text-label text-subtle">{t('origin.countryOfOrigin')}</dt>
              <dd className="heading-md">{origin}</dd>
            </div>
          ) : null}
          {meltPour ? (
            <div>
              <dt className="text-label text-subtle">{t('origin.meltPour')}</dt>
              <dd className="heading-md">{meltPour}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-label text-subtle">{t('hero.route')}</dt>
            <dd className="heading-md">{t(`routes.${body.product.route}`)}</dd>
          </div>
        </dl>
      ) : null}
      <ol className="relative grid gap-0 sm:flex sm:gap-0 sm:overflow-x-auto sm:[mask-image:linear-gradient(90deg,#000_92%,transparent)] sm:pb-3 print:[mask-image:none]">
        {steps.map((s, i) => {
          const name =
            s.kind === 'supply' ? fnLabel(s.key, pick(locale, s.name, s.nameZh)) : pick(locale, s.name, s.nameZh)
          const site = s.siteName ? pick(locale, s.siteName, s.siteNameZh) : null
          return (
            <li
              key={`${s.key}-${i}`}
              className="relative flex gap-3 pb-5 sm:min-w-[132px] sm:flex-1 sm:flex-col sm:gap-2 sm:pr-4 sm:pb-0"
            >
              <span
                aria-hidden
                className="absolute top-7 bottom-0 left-[13px] w-px bg-[linear-gradient(to_bottom,var(--border-strong),color-mix(in_oklab,var(--brand)_45%,var(--border)))] sm:top-[13px] sm:right-0 sm:bottom-auto sm:left-7 sm:h-px sm:w-auto sm:bg-[linear-gradient(to_right,var(--border-strong),color-mix(in_oklab,var(--brand)_45%,var(--border)))]"
              />
              <span
                aria-hidden
                className={cn(
                  'relative z-[1] grid size-[27px] shrink-0 place-items-center rounded-[8px] ring-1 ring-inset',
                  s.kind === 'supply'
                    ? 'bg-surface-2 text-muted ring-border'
                    : 'bg-[color-mix(in_oklab,var(--brand)_10%,var(--surface))] text-[var(--brand-ink)] ring-[color-mix(in_oklab,var(--brand)_30%,transparent)]',
                )}
              >
                {s.kind === 'supply' ? <Mountain size={13} strokeWidth={2} /> : <Factory size={13} strokeWidth={2} />}
              </span>
              <div className="min-w-0">
                <div className="text-label text-subtle">
                  {s.kind === 'supply' && s.tier ? t('origin.tier', { tier: s.tier }) : t('origin.process')}
                </div>
                <div className="heading-sm text-fg">{name}</div>
                {site && site !== name ? <div className="text-caption text-muted">{site}</div> : null}
                <div className="text-label text-subtle">{countryName(locale, s.country)}</div>
              </div>
            </li>
          )
        })}
        <li className="relative flex gap-3 sm:min-w-[132px] sm:flex-1 sm:flex-col sm:gap-2">
          <span
            aria-hidden
            className="relative z-[1] grid size-[27px] shrink-0 place-items-center rounded-[8px] bg-[var(--brand)] text-[var(--on-brand)] shadow-[0_4px_14px_-4px_color-mix(in_oklab,var(--brand)_60%,transparent)]"
          >
            <BadgeCheck size={14} strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <div className="text-label text-subtle">{t('origin.final')}</div>
            <div className="heading-sm text-fg">{unitLabel}</div>
            {unitCode ? <Mono className="text-caption text-muted">{unitCode}</Mono> : null}
          </div>
        </li>
      </ol>
    </Section>
  )
}

// ─── Supply chain ────────────────────────────────────────────────────────────

export function SupplySection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const tiers = [1, 2].map((tier) => ({
    tier,
    parties: body.supplyChain.filter((p) => (tier === 1 ? p.tier <= 1 : p.tier >= 2)),
  }))
  return (
    <Section id="supply" title={t('supply.title')} subtitle={t('supply.subtitle')}>
      {body.supplyChain.length === 0 ? (
        <p className="text-caption text-muted">{t('supply.empty')}</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {tiers.map(({ tier, parties }) =>
            parties.length ? (
              <div key={tier}>
                <h3 className="text-label font-medium text-subtle">
                  {t(tier === 1 ? 'supply.tier1' : 'supply.tier2')}
                </h3>
                <ul className="mt-2">
                  {parties.map((p, i) => (
                    <li
                      key={`${p.name}-${i}`}
                      className="flex items-baseline justify-between gap-3 border-b border-border py-2.5"
                    >
                      <span className="text-body text-fg">{pick(locale, p.name, p.nameZh)}</span>
                      <span className="shrink-0 text-caption text-muted">{countryName(locale, p.country)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
    </Section>
  )
}

// ─── Certificates ────────────────────────────────────────────────────────────

const DECLARATION_KEYS = [
  'certificates.epd',
  'certificates.low_carbon_label',
  'certificates.verification',
  'certificates.reach',
  'supply_chain.supplier_declarations',
] as const

export function CertificatesSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const now = Date.now()
  const declarations = DECLARATION_KEYS.filter((k) => k in body.attributes)
  const kindLabel = (k: string) => {
    const s = t(`certs.kinds.${k}`)
    return s === `certs.kinds.${k}` ? k.replace(/_/g, ' ').toUpperCase() : s
  }
  return (
    <Section id="certificates" title={t('certs.title')}>
      {body.certificates.length === 0 && declarations.length === 0 ? (
        <p className="text-caption text-muted">{t('certs.empty')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {body.certificates.map((c, i) => {
            const expired = c.validUntil ? new Date(c.validUntil).getTime() < now : false
            return (
              <li key={`${c.kind}-${i}`} className="flex gap-3 rounded-card border border-border bg-surface p-4">
                <BadgeCheck
                  aria-hidden
                  size={18}
                  className={cn('mt-0.5 shrink-0', expired ? 'text-subtle' : 'text-success')}
                />
                <div className="min-w-0">
                  <div className="heading-sm text-fg">{kindLabel(c.kind)}</div>
                  <Mono className="text-caption text-muted">{c.reference}</Mono>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-label text-subtle">
                    {c.issuer ? <span>{t('certs.issuedBy', { issuer: c.issuer })}</span> : null}
                    {c.validUntil ? (
                      expired ? (
                        <span className="text-warning">{t('certs.expired')}</span>
                      ) : (
                        <span>{t('certs.validUntil', { date: fmtDate(locale, c.validUntil) })}</span>
                      )
                    ) : null}
                    <span>· {t(`certs.subject.${c.subject}`)}</span>
                  </div>
                </div>
              </li>
            )
          })}
          {declarations.map((k) => {
            const hidden = ctx.hiddenTier(k)
            return (
              <li key={k} className="flex gap-3 rounded-card border border-border bg-surface p-4">
                <FileText aria-hidden size={18} className="mt-0.5 shrink-0 text-subtle" />
                <div className="min-w-0">
                  <div className="heading-sm text-fg">{attrLabel(k, locale)}</div>
                  {hidden ? (
                    <div className="mt-0.5 inline-flex items-center gap-1.5 text-caption text-subtle">
                      <Lock aria-hidden size={13} />
                      {t(`locked.${hidden}`)}
                    </div>
                  ) : (
                    <>
                      <div className="text-caption break-words text-muted">
                        {fmtAttr(k, body.attributes[k], locale, t)}
                      </div>
                      <div className="mt-1">
                        <Provenance attr={body.attributes[k]} ctx={ctx} compact />
                      </div>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

// ─── Full data set ───────────────────────────────────────────────────────────

export function AllDataSection({ ctx }: { ctx: SectionCtx }) {
  const { t, locale, body } = ctx
  const keys = Object.keys(body.attributes).filter((k) => ctx.visible(k))
  const groups = (Object.keys(GROUP_LABELS) as AttrGroup[])
    .map((g) => ({ g, keys: keys.filter((k) => body.attributes[k]?.group === g) }))
    .filter((x) => x.keys.length > 0)
  return (
    <section id="data" aria-labelledby="data-h" className="pt-12 sm:pt-16 print:break-before-page">
      <details className="group rounded-card border border-border bg-surface open:pb-2">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
          <h2 id="data-h" className="flex flex-col">
            <span className="heading-md text-fg">{t('all.title')}</span>
            <span className="text-caption font-normal text-muted">{t('all.summary', { count: keys.length })}</span>
          </h2>
          <span aria-hidden className="text-[20px] leading-none text-subtle transition-transform group-open:rotate-45">
            +
          </span>
        </summary>
        <div className="overflow-x-auto px-5 sm:px-6">
          <table className="w-full min-w-[560px] border-collapse text-caption">
            <thead>
              <tr className="border-b border-strong text-left text-label text-subtle">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t('all.field')}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t('all.value')}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {t('all.provenance')}
                </th>
              </tr>
            </thead>
            {groups.map(({ g, keys: gk }) => (
              <tbody key={g}>
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={3}
                    className="pt-4 pb-1 text-left text-label font-medium text-[var(--brand-ink)]"
                  >
                    {locale === 'zh-CN' ? GROUP_LABELS[g].zh : GROUP_LABELS[g].en}
                  </th>
                </tr>
                {gk.map((k) => (
                  <tr key={k} className="border-b border-border align-top">
                    <th scope="row" className="py-2 pr-4 text-left font-normal text-muted">
                      {attrLabel(k, locale)}
                    </th>
                    <td className="py-2 pr-4 break-words text-fg tabular-nums">
                      {fmtAttr(k, body.attributes[k], locale, t)}
                    </td>
                    <td className="py-2">
                      <Provenance attr={body.attributes[k]} ctx={ctx} />
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </details>
    </section>
  )
}

// ─── Trust ───────────────────────────────────────────────────────────────────

export function TrustSection({
  ctx,
  valid,
  keyId,
  bodySha256,
  signature,
  signedAt,
  upi,
}: {
  ctx: SectionCtx
  valid: boolean
  keyId: string
  bodySha256: string
  signature: string
  signedAt: string
  upi: string
}) {
  const { t, locale, body } = ctx
  const enc = encodeURIComponent(upi)
  const linkCls =
    'inline-flex h-9 items-center gap-2 rounded-control px-3.5 text-caption font-medium transition-colors focus-visible:outline-2'
  return (
    <Section id="trust" title={t('trust.title')} subtitle={t('trust.subtitle')}>
      <div className="grid gap-6 rounded-card border border-border bg-surface p-5 shadow-[var(--highlight),var(--elev-sm)] sm:grid-cols-[minmax(0,1fr)_auto] sm:p-7 print:shadow-none">
        <div className="min-w-0">
          <div
            className={cn(
              'mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption font-medium',
              valid ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
            )}
          >
            {valid ? <ShieldCheck aria-hidden size={16} /> : <ShieldAlert aria-hidden size={16} />}
            {valid ? t('seal.validHint') : t('seal.invalidHint')}
          </div>
          <dl className="grid gap-3 text-caption">
            <TrustRow label={t('trust.issuer')}>{pick(locale, body.issuer.name, body.issuer.nameZh)}</TrustRow>
            <TrustRow label={t('trust.did')}>
              <Mono>{body.issuer.did}</Mono>
            </TrustRow>
            {body.issuer.uscc ? (
              <TrustRow label={t('trust.uscc')}>
                <Mono>{body.issuer.uscc}</Mono>
              </TrustRow>
            ) : null}
            {body.issuer.bpnl ? (
              <TrustRow label={t('trust.bpnl')}>
                <Mono>{body.issuer.bpnl}</Mono>
              </TrustRow>
            ) : null}
            <TrustRow label={t('trust.keyId')}>
              <Mono>{keyId}</Mono>
            </TrustRow>
            <TrustRow label={t('trust.sha')}>
              <Mono>{bodySha256}</Mono>
            </TrustRow>
            <TrustRow label={t('trust.signature')}>
              <Mono>{`${signature.slice(0, 24)}…${signature.slice(-8)}`}</Mono>
            </TrustRow>
            <TrustRow label={t('trust.signedAt')}>
              <span className="tabular-nums">{fmtDateTime(locale, signedAt)}</span>
              <span className="ml-2 text-subtle">· {t('trust.algorithm')}</span>
            </TrustRow>
            {body.previous ? (
              <TrustRow label={t('trust.previous')}>
                <span className="tabular-nums">v{body.previous.version}</span>{' '}
                <Mono className="text-subtle">{body.previous.bodySha256.slice(0, 16)}…</Mono>
              </TrustRow>
            ) : null}
            {body.changeReason && body.version > 1 ? (
              <TrustRow label={t('trust.changeReason')}>{body.changeReason}</TrustRow>
            ) : null}
          </dl>
          <div className="mt-6 flex flex-wrap gap-2 print:hidden">
            <a
              href={`/api/passports/${enc}/verify`}
              className={cn(linkCls, 'bg-[var(--brand)] text-[var(--on-brand)] hover:opacity-90')}
            >
              <Fingerprint aria-hidden size={15} />
              {t('trust.verify')}
            </a>
            <a
              href={`/api/passports/${enc}/body.json`}
              className={cn(linkCls, 'border border-strong bg-surface text-fg hover:bg-surface-2')}
            >
              <FileText aria-hidden size={15} />
              {t('trust.json')}
            </a>
          </div>
        </div>
        <figure className="flex flex-col items-center gap-2 sm:w-[136px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/passports/${enc}/qr.svg`}
            alt={t('trust.qr')}
            width={128}
            height={128}
            className="size-32 rounded-control border border-border bg-[var(--steel-0)] p-1.5"
          />
          <figcaption className="text-center text-label text-subtle">{t('trust.qr')}</figcaption>
        </figure>
      </div>
    </Section>
  )
}

function TrustRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-label text-subtle sm:text-caption">{label}</dt>
      <dd className="min-w-0 text-fg">{children}</dd>
    </div>
  )
}
