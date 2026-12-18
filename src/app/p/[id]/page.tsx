/**
 * Public steel passport — /p/[id] (id = UPI).
 *
 * Fully server-rendered: no client components, no auth, nothing animates on
 * first paint. Mobile-first (scanned from QR codes on coils), A4 print-ready.
 * `?lang=en|zh-CN` · `?view=public|customer|authority`.
 *
 * Access tiers are enforced server-side: anonymous readers only ever get the
 * public tier. Members of the issuing tenant's network (customers, suppliers)
 * may open the legitimate-interest view; internal members and platform owners
 * may open the authority view. A disallowed view falls back to public and the
 * switcher links to sign-in instead.
 */
import type { Metadata } from 'next'
import type { CSSProperties, ReactNode } from 'react'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { AlertTriangle, Ban, Eye, ShieldAlert, ShieldCheck } from 'lucide-react'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { AppLocale } from '@/i18n/config'
import { getSession, getTenantCtx } from '@/server/auth/session'
import { getPublicPassport, recordScan } from '@/server/services/passports'
import { canonicalize, sha256Hex, verifyBody } from '@/server/trust/sign'
import { parseView, passportLocale, passportT, tiersFor, type PassportView } from '../i18n'
import { fmtDate, fmtNumber, safeAccent } from './format'
import {
  AllDataSection,
  CarbonSection,
  CertificatesSection,
  IdentitySection,
  MillCertificateSection,
  Mono,
  OriginSection,
  RecycledSection,
  SupplySection,
  TrustSection,
  type SectionCtx,
} from './sections'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const load = cache(async (id: string) => getPublicPassport(id))

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params
  searchParams: Search
}): Promise<Metadata> {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const locale = await passportLocale(sp.lang)
  const t = passportT(locale)
  const data = await load(id)
  if (!data) return { title: t('notFound.title'), robots: { index: false } }
  const { body } = data
  const product = pick(locale, body.product.name, body.product.nameZh)
  return {
    title: t('meta.title', { product, upi: body.id }),
    description: t('meta.description', {
      product,
      heat: body.trace.heat ?? '—',
      issuer: pick(locale, body.issuer.name, body.issuer.nameZh),
    }),
    robots: { index: data.passport.state === 'published', follow: false },
  }
}

export default async function PublicPassportPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  const data = await load(id)
  if (!data) notFound()

  const locale = await passportLocale(sp.lang)
  const t = passportT(locale)
  const { passport, version, body, brand, tenant } = data

  const [session, member] = await Promise.all([getSession(), getTenantCtx('any')])
  const inTenant = member?.tenantId === passport.tenantId
  const allowedViews: PassportView[] =
    session?.platformRole === 'owner' || (inTenant && member?.membership.kind === 'internal')
      ? ['public', 'customer', 'authority']
      : inTenant
        ? ['public', 'customer']
        : ['public']
  const requested = parseView(sp.view)
  const view: PassportView = allowedViews.includes(requested) ? requested : 'public'

  // Record the scan after the response is sent.
  after(async () => {
    try {
      await recordScan({ passportId: passport.id, tenantId: passport.tenantId, locale, audience: view })
    } catch {
      /* scans are best-effort */
    }
  })

  // Signature + hash check, server-side, on every render.
  let valid = false
  try {
    valid = verifyBody(version.body, version.signature) && sha256Hex(canonicalize(version.body)) === version.bodySha256
  } catch {
    valid = false
  }

  const tiers = tiersFor(view)
  const visible = (key: string) => {
    const a = body.attributes[key]
    return !!a && tiers.includes(a.tier)
  }
  const hiddenTier = (key: string): 'legitimate' | 'authority' | null => {
    const a = body.attributes[key]
    if (!a || tiers.includes(a.tier)) return null
    return a.tier === 'public' ? null : a.tier
  }
  const upi = body.id
  const base = `/p/${encodeURIComponent(upi)}`
  const href = (patch: { view?: PassportView; lang?: AppLocale }) => {
    const q = new URLSearchParams()
    const l = patch.lang ?? (typeof sp.lang === 'string' ? sp.lang : null)
    const v = patch.view ?? view
    if (l) q.set('lang', l)
    if (v !== 'public') q.set('view', v)
    const s = q.toString()
    return s ? `${base}?${s}` : base
  }
  const ctx: SectionCtx = { t, locale, body, view, visible, hiddenTier, href }

  const accent = safeAccent(brand?.accent)
  const style = (accent ? { '--brand': accent } : {}) as CSSProperties
  const preset = brand?.preset ?? 'editorial'
  const issuerName = pick(locale, body.issuer.name, body.issuer.nameZh)
  const tagline = brand ? pick(locale, brand.tagline, brand.taglineZh) : ''
  const productName = pick(locale, body.product.name, body.product.nameZh)
  const unitIsBundle = body.trace.unitKind === 'bundle'
  const showCredit = brand?.showPlatformCredit ?? true
  const contactEmail = brand?.contactEmail ?? null
  const website = body.issuer.website ?? tenant?.website ?? null
  const datasetLabel = t('hero.dataSet', { version: body.dataSet })

  const titleCls =
    preset === 'industrial'
      ? 'font-sans text-[36px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[52px]'
      : preset === 'technical'
        ? 'font-sans text-[34px] leading-[1.08] font-medium tracking-[-0.02em] sm:text-[46px]'
        : 'display-lg sm:display-xl'

  return (
    <div lang={locale} className="pp-root min-h-dvh bg-canvas text-fg" style={style}>
      <div aria-hidden className="h-1 bg-[var(--brand)]" />

      {/* ── Branded header ─────────────────────────────────────────────── */}
      <header className="mx-auto flex max-w-[960px] items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {brand?.logoFileId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/brand-asset/${brand.logoFileId}`}
              alt={issuerName}
              height={32}
              className="h-8 w-auto max-w-[180px] object-contain"
            />
          ) : (
            <span className="truncate heading-md text-fg">{issuerName}</span>
          )}
          {tagline ? (
            <span className="hidden truncate border-l border-border pl-3 text-caption text-muted sm:inline">
              {tagline}
            </span>
          ) : null}
        </div>
        <nav
          aria-label={t('lang.label')}
          className="flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 text-label print:hidden"
        >
          {(['en', 'zh-CN'] as const).map((l) => (
            <a
              key={l}
              href={href({ lang: l })}
              hrefLang={l}
              lang={l}
              aria-current={locale === l ? 'true' : undefined}
              className={cn(
                'rounded-full px-2.5 py-1 font-medium',
                locale === l ? 'bg-fg text-canvas' : 'text-muted hover:text-fg',
              )}
            >
              {l === 'en' ? t('lang.en') : t('lang.zh')}
            </a>
          ))}
        </nav>
      </header>

      {/* ── State banners ─────────────────────────────────────────────── */}
      <div className="mx-auto max-w-[960px] px-5 sm:px-8">
        {passport.state === 'revoked' ? (
          <Banner tone="danger" icon={<Ban aria-hidden size={18} />} title={t('banners.revokedTitle')}>
            {t('banners.revoked')}
          </Banner>
        ) : passport.state === 'suspended' ? (
          <Banner tone="warning" icon={<AlertTriangle aria-hidden size={18} />} title={t('banners.suspendedTitle')}>
            {t('banners.suspended')}
          </Banner>
        ) : null}
        {view !== 'public' ? (
          <Banner tone="info" icon={<Eye aria-hidden size={18} />}>
            {t(view === 'customer' ? 'views.customerBanner' : 'views.authorityBanner')}
          </Banner>
        ) : null}
      </div>

      <main className="mx-auto max-w-[960px] px-5 pb-16 sm:px-8">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section aria-labelledby="pp-title" className="pt-6 pb-8 sm:pt-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span
              className={cn(
                'text-label font-medium text-[var(--brand-ink)]',
                preset === 'technical' ? 'font-mono tracking-[0.06em] uppercase' : 'eyebrow text-[var(--brand-ink)]',
              )}
            >
              {t('hero.eyebrow')}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label font-medium',
                valid ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
              )}
              title={valid ? t('seal.validHint') : t('seal.invalidHint')}
            >
              {valid ? <ShieldCheck aria-hidden size={13} /> : <ShieldAlert aria-hidden size={13} />}
              {valid ? t('seal.valid') : t('seal.invalid')}
            </span>
          </div>

          <h1 id="pp-title" className={cn('mt-4 text-balance text-fg', titleCls)}>
            {productName}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-muted">
            <span className="text-fg">{body.product.gradeEn}</span>
            {body.product.gradeGb ? (
              <span title={t('hero.gradeGbHint')} className="rounded-full border border-border px-2 py-px text-label">
                {t('hero.gradeGb')} {body.product.gradeGb}
              </span>
            ) : null}
            <span aria-hidden>·</span>
            <span>{t(`forms.${body.product.form}`)}</span>
            {body.product.standard ? (
              <>
                <span aria-hidden>·</span>
                <span>{body.product.standard}</span>
              </>
            ) : null}
          </p>

          {brand?.coverFileId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/brand-asset/${brand.coverFileId}`}
              alt=""
              width={1600}
              height={600}
              className="mt-8 aspect-[8/3] w-full rounded-card border border-border object-cover print:hidden"
            />
          ) : null}

          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-4">
            <HeroItem label={t('hero.upi')} className="col-span-2">
              <Mono className="text-[15px] text-fg">{upi}</Mono>
            </HeroItem>
            <HeroItem label={t('hero.heat')}>
              <Mono className="text-[15px] text-fg">{body.trace.heat ?? '—'}</Mono>
            </HeroItem>
            <HeroItem label={unitIsBundle ? t('hero.bundle') : t('hero.coil')}>
              <Mono className="text-[15px] text-fg">{body.trace.coil ?? '—'}</Mono>
            </HeroItem>
            <HeroItem label={t('hero.issued')}>
              <span className="tabular-nums">{fmtDate(locale, body.issuedAt)}</span>
            </HeroItem>
            <HeroItem label={t('hero.versionLabel')}>
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="tabular-nums">v{body.version}</span>
                <span className="rounded-full bg-[color-mix(in_oklab,var(--brand)_10%,transparent)] px-2 py-px text-label font-medium text-[var(--brand-ink)]">
                  {datasetLabel}
                </span>
              </span>
            </HeroItem>
            <HeroItem label={t('hero.quantity')}>
              <span className="tabular-nums">
                {body.trace.quantityT === null
                  ? '—'
                  : t('hero.tonnes', { value: fmtNumber(locale, body.trace.quantityT, 3) })}
              </span>
            </HeroItem>
            <HeroItem label={t('hero.cn')}>
              <Mono>{body.product.cnCode ?? '—'}</Mono>
            </HeroItem>
          </dl>
        </section>

        {/* ── Access-tier switcher (demo) ──────────────────────────────── */}
        <nav
          aria-label={t('views.label')}
          className="flex flex-col gap-2 rounded-card border border-border bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between print:hidden"
        >
          <div className="flex items-center gap-1 rounded-control bg-surface p-0.5 shadow-xs">
            {(['public', 'customer', 'authority'] as const).map((v) => (
              <a
                key={v}
                href={
                  allowedViews.includes(v) ? href({ view: v }) : `/login?next=${encodeURIComponent(href({ view: v }))}`
                }
                aria-current={view === v ? 'page' : undefined}
                className={cn(
                  'flex-1 rounded-[6px] px-3 py-1.5 text-center text-caption font-medium sm:flex-none',
                  view === v ? 'bg-fg text-canvas' : 'text-muted hover:text-fg',
                )}
              >
                {t(`views.${v}`)}
              </a>
            ))}
          </div>
          <p className="text-label text-subtle sm:max-w-[52%] sm:text-right">{t('views.demoNote')}</p>
        </nav>

        <CarbonSection ctx={ctx} />
        <RecycledSection ctx={ctx} />
        <MillCertificateSection ctx={ctx} />
        <OriginSection ctx={ctx} />
        <SupplySection ctx={ctx} />
        <CertificatesSection ctx={ctx} />
        <IdentitySection ctx={ctx} />
        <TrustSection
          ctx={ctx}
          valid={valid}
          keyId={version.keyId}
          bodySha256={version.bodySha256}
          signature={version.signature}
          signedAt={version.createdAt.toISOString()}
          upi={upi}
        />
        <AllDataSection ctx={ctx} />
      </main>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-[960px] gap-4 px-5 py-8 text-caption text-muted sm:grid-cols-[1fr_auto] sm:px-8">
          <div className="grid gap-2">
            <p className="text-fg">{issuerName}</p>
            {contactEmail || website ? (
              <p className="flex flex-wrap gap-x-4">
                {contactEmail ? (
                  <span>
                    {t('footer.contact')}:{' '}
                    <a className="text-fg underline decoration-1 underline-offset-4" href={`mailto:${contactEmail}`}>
                      {contactEmail}
                    </a>
                  </span>
                ) : null}
                {website ? (
                  <span>
                    {t('footer.website')}:{' '}
                    <a
                      className="text-fg underline decoration-1 underline-offset-4"
                      href={website}
                      rel="noopener noreferrer"
                    >
                      {website.replace(/^https?:\/\//, '')}
                    </a>
                  </span>
                ) : null}
              </p>
            ) : null}
            <p className="text-label text-subtle">{t('footer.regulatory')}</p>
            <p className="hidden text-label text-subtle print:block">
              {t('footer.printed', { upi, version: body.version })}
            </p>
          </div>
          {showCredit ? <p className="self-end text-label text-subtle sm:text-right">{t('footer.credit')}</p> : null}
        </div>
      </footer>
    </div>
  )
}

function HeroItem({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-label text-subtle">{label}</dt>
      <dd className="mt-1 text-body text-fg">{children}</dd>
    </div>
  )
}

function Banner({
  tone,
  icon,
  title,
  children,
}: {
  tone: 'danger' | 'warning' | 'info'
  icon: ReactNode
  title?: string
  children: ReactNode
}) {
  const cls = {
    danger: 'border-danger/30 bg-danger-soft text-danger',
    warning: 'border-warning/30 bg-warning-soft text-warning',
    info: 'border-info/30 bg-info-soft text-info',
  }[tone]
  return (
    <div role={tone === 'info' ? 'note' : 'alert'} className={cn('mt-3 flex gap-3 rounded-card border px-4 py-3', cls)}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="text-caption">
        {title ? <p className="font-medium">{title}</p> : null}
        <p className="text-fg/80">{children}</p>
      </div>
    </div>
  )
}
