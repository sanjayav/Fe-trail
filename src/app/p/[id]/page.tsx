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
import { hasSeparatePassportHost, platformBaseUrl } from '@/lib/site'
import type { Metadata } from 'next'
import type { CSSProperties, ReactNode } from 'react'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { AlertTriangle, Ban, Eye, Lock, ShieldAlert, ShieldCheck } from 'lucide-react'
import { FeMark } from '@/components/brand/fe-mark'
import { AeiforoLogo, SmartEsgLogo } from '@/components/brand/partner-logos'
import { Wordmark } from '@/components/brand/wordmark'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { AppLocale } from '@/i18n/config'
import { getSession, getTenantCtx } from '@/server/auth/session'
import { getPublicPassport, recordScan } from '@/server/services/passports'
import { canonicalize, sha256Hex, verifyBody } from '@/server/trust/sign'
import { parseView, passportLocale, passportT, tiersFor, type PassportView } from '../i18n'
import { asNumber, fmtDate, fmtNumber, safeAccent } from './format'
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
  // With no explicit ?view=, signed-in customers open on the richest everyday view they may see (not authority).
  const requested: PassportView =
    sp.view !== undefined ? parseView(sp.view) : allowedViews.includes('customer') ? 'customer' : 'public'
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
  // A revoked or suspended passport keeps a valid signature but must not read as "verified".
  const sealLabel = !valid
    ? t('seal.invalid')
    : passport.state === 'revoked'
      ? t('seal.revoked')
      : passport.state === 'suspended'
        ? t('seal.suspended')
        : t('seal.valid')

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
  // Sign-in lives on the platform host; after it, /p/… on the platform redirects back here.
  const loginBase = hasSeparatePassportHost() ? platformBaseUrl() : ''
  const viewHref = (v: PassportView) =>
    allowedViews.includes(v) ? href({ view: v }) : `${loginBase}/login?next=${encodeURIComponent(href({ view: v }))}`
  const ctx: SectionCtx = { t, locale, body, view, visible, hiddenTier, href, viewHref }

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
      ? 'font-sans text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-[56px]'
      : preset === 'technical'
        ? 'font-sans text-[34px] leading-[1.08] font-medium tracking-[-0.025em] sm:text-[48px]'
        : 'font-serif text-[42px] leading-[1.02] font-normal tracking-[-0.03em] sm:text-[64px] [font-variation-settings:"opsz"_72]'

  // Hero headline figures — same tier rules as the sections below.
  const pcf = visible('carbon.pcf') ? asNumber(body.attributes['carbon.pcf']?.value) : null
  const clsRaw = body.attributes['carbon.performance_class']?.value
  const pcfClass = visible('carbon.performance_class') && typeof clsRaw === 'string' ? clsRaw : null
  const recycled = visible('circularity.recycled_content')
    ? asNumber(body.attributes['circularity.recycled_content']?.value)
    : null

  const sectionLinks = [
    ['carbon', t('carbon.title')],
    ['recycled', t('recycled.title')],
    ['mtc', t('mtc.badge')],
    ['origin', t('origin.title')],
    ['supply', t('supply.title')],
    ['certificates', t('certs.title')],
    ['trust', t('trust.title')],
  ] as const

  return (
    <div lang={locale} className="pp-root min-h-dvh bg-canvas text-fg" style={style}>
      <div
        aria-hidden
        className="h-1 bg-[linear-gradient(90deg,var(--brand),color-mix(in_oklab,var(--brand)_55%,var(--ember)))]"
      />

      {/* ── Branded header ─────────────────────────────────────────────── */}
      <header className="mx-auto flex max-w-[1040px] items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-8">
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
          className="flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 text-label shadow-xs print:hidden"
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
      <div className="mx-auto max-w-[1040px] px-5 sm:px-8">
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

      <main className="mx-auto max-w-[1040px] px-5 pb-16 sm:px-8">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section
          aria-labelledby="pp-title"
          className="relative mt-4 overflow-hidden rounded-[20px] border border-border bg-surface shadow-[var(--highlight),var(--elev-lg)] print:rounded-none print:border-0 print:shadow-none"
        >
          {/* atmosphere: brand aurora + hairline grid, static (nothing animates on first paint) */}
          <div aria-hidden className="pointer-events-none absolute inset-0 print:hidden">
            <div className="absolute -top-40 -right-24 h-[420px] w-[620px] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--brand)_18%,transparent),transparent)]" />
            <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(70%_80%_at_85%_0%,#000,transparent_70%)] opacity-70 [--grid-size:32px]" />
          </div>

          <div className="relative grid gap-6 px-5 pt-6 pb-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10 sm:px-9 sm:pt-9">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span
                  className={cn(
                    'text-label font-semibold text-[var(--brand-ink)]',
                    preset === 'technical'
                      ? 'font-mono tracking-[0.06em] uppercase'
                      : 'eyebrow !text-[var(--brand-ink)]',
                  )}
                >
                  {t('hero.eyebrow')}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label font-medium ring-1 ring-inset',
                    valid && passport.state === 'suspended'
                      ? 'bg-warning-soft text-warning ring-warning/20'
                      : valid && passport.state !== 'revoked'
                        ? 'bg-success-soft text-success ring-success/20'
                        : 'bg-danger-soft text-danger ring-danger/20',
                  )}
                  title={valid ? t('seal.validHint') : t('seal.invalidHint')}
                >
                  {valid ? <ShieldCheck aria-hidden size={13} /> : <ShieldAlert aria-hidden size={13} />}
                  {sealLabel}
                </span>
              </div>

              <h1 id="pp-title" className={cn('mt-4 text-balance text-fg', titleCls)}>
                {productName}
              </h1>
              <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-body text-muted">
                <span className="rounded-full bg-fg px-2.5 py-0.5 text-label font-semibold text-canvas">
                  {body.product.gradeEn}
                </span>
                {body.product.gradeGb ? (
                  <span
                    title={t('hero.gradeGbHint')}
                    className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-label"
                  >
                    {t('hero.gradeGb')} {body.product.gradeGb}
                  </span>
                ) : null}
                <span>{t(`forms.${body.product.form}`)}</span>
                {body.product.standard ? (
                  <>
                    <span aria-hidden className="text-subtle">
                      ·
                    </span>
                    <span>{body.product.standard}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="hidden sm:block">
              <Seal valid={valid} version={body.version} ring={t('seal.ring')} label={sealLabel} />
            </div>
          </div>

          {/* headline figures */}
          <dl className="relative grid grid-cols-2 border-t border-border sm:grid-cols-4">
            <HeroFigure label={t('carbon.title')} className="col-span-2 sm:col-span-1">
              <span className="flex items-baseline gap-2">
                <span className="text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                  {pcf === null ? '—' : fmtNumber(locale, pcf, 2, 2)}
                </span>
                {pcfClass ? (
                  <span className="inline-flex items-baseline gap-1.5" title={t('carbon.classNote')}>
                    <span className="rounded-[5px] bg-[var(--brand)] px-1.5 py-0.5 text-label font-semibold text-[var(--on-brand)]">
                      {t('carbon.classLabel', { cls: pcfClass })}
                    </span>
                    {/* CLAUDE.md rule 9: the ESPR steel classes are a draft — say so wherever the class appears. */}
                    <span className="text-label text-subtle">{t('carbon.classDraftTag')}</span>
                  </span>
                ) : null}
              </span>
              <span className="mt-1 block text-label text-subtle">{t('carbon.unitShort')}</span>
            </HeroFigure>
            <HeroFigure label={t('recycled.title')}>
              <span className="text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                {recycled === null ? '—' : `${fmtNumber(locale, recycled, 1)}%`}
              </span>
            </HeroFigure>
            <HeroFigure label={t('hero.quantity')}>
              <span className="text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                {body.trace.quantityT === null ? '—' : fmtNumber(locale, body.trace.quantityT, 2)}
              </span>
              {body.trace.quantityT === null ? null : <span className="ml-1 text-caption text-muted">t</span>}
            </HeroFigure>
            <HeroFigure label={t('hero.issued')} className="col-span-2 sm:col-span-1">
              <span className="text-[17px] leading-tight font-semibold tabular-nums">
                {fmtDate(locale, body.issuedAt)}
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-label text-subtle tabular-nums">v{body.version}</span>
                <span className="rounded-full bg-[color-mix(in_oklab,var(--brand)_10%,transparent)] px-2 py-px text-label font-medium text-[var(--brand-ink)]">
                  {datasetLabel}
                </span>
              </span>
            </HeroFigure>
          </dl>

          {/* identifiers */}
          <dl className="relative grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border bg-surface-2/50 px-5 py-5 sm:grid-cols-4 sm:px-9">
            <HeroItem label={t('hero.upi')} className="col-span-2">
              <Mono className="text-[15px] font-medium text-fg">{upi}</Mono>
            </HeroItem>
            <HeroItem label={t('hero.heat')}>
              <Mono className="text-[15px] text-fg">{body.trace.heat ?? '—'}</Mono>
            </HeroItem>
            <HeroItem label={unitIsBundle ? t('hero.bundle') : t('hero.coil')}>
              <Mono className="text-[15px] text-fg">{body.trace.coil ?? '—'}</Mono>
            </HeroItem>
            <HeroItem label={t('hero.cn')}>
              <Mono>{body.product.cnCode ?? '—'}</Mono>
            </HeroItem>
            <HeroItem label={t('hero.route')} className="col-span-2 sm:col-span-3">
              {t(`routes.${body.product.route}`)}
            </HeroItem>
          </dl>
        </section>

        {brand?.coverFileId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/brand-asset/${brand.coverFileId}`}
            alt=""
            width={1600}
            height={600}
            className="mt-6 aspect-[8/3] w-full rounded-card border border-border object-cover print:hidden"
          />
        ) : null}

        {/* ── Access tier + section index ──────────────────────────────── */}
        <div className="mt-6 flex flex-col gap-3 print:hidden">
          <nav
            aria-label={t('views.label')}
            className="flex flex-col gap-2 rounded-card border border-border bg-surface p-2 shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-1 rounded-[9px] bg-surface-2 p-0.5">
              {(['public', 'customer', 'authority'] as const).map((v) => (
                <a
                  key={v}
                  href={viewHref(v)}
                  aria-current={view === v ? 'page' : undefined}
                  className={cn(
                    'inline-flex flex-1 items-center justify-center gap-1.5 rounded-[7px] px-3 py-1.5 text-caption font-medium sm:flex-none',
                    view === v ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-muted hover:text-fg',
                  )}
                >
                  {allowedViews.includes(v) ? null : <Lock aria-hidden size={12} className="text-subtle" />}
                  {t(`views.${v}`)}
                </a>
              ))}
            </div>
            <p className="px-2 text-label text-subtle sm:max-w-[52%] sm:text-right">{t('views.demoNote')}</p>
          </nav>
          <nav aria-label={t('nav.label')} className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <ul className="flex gap-1.5 whitespace-nowrap">
              {sectionLinks.map(([id, label]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex h-8 items-center rounded-full border border-border bg-surface px-3 text-caption text-muted transition-colors hover:border-strong hover:text-fg"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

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
        <div className="mx-auto grid max-w-[1040px] gap-6 px-5 py-9 text-caption text-muted sm:grid-cols-[1fr_auto] sm:px-8">
          <div className="grid gap-2">
            <p className="heading-sm text-fg">{issuerName}</p>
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
            <p className="max-w-xl text-label text-subtle">{t('footer.regulatory')}</p>
            <p className="hidden text-label text-subtle print:block">
              {t('footer.printed', { upi, version: body.version })}
            </p>
          </div>
          {showCredit ? (
            <div className="flex flex-col gap-2 self-end sm:items-end">
              <span className="flex items-center gap-2 text-fg">
                <FeMark size={22} />
                <Wordmark className="text-[17px]" />
              </span>
              <span className="flex items-center gap-2.5 text-subtle">
                <AeiforoLogo className="h-4" />
                <span className="h-3 w-px bg-border" aria-hidden />
                <SmartEsgLogo className="h-4" />
              </span>
              <p className="text-label text-subtle sm:text-right">{t('footer.credit')}</p>
            </div>
          ) : null}
        </div>
      </footer>
    </div>
  )
}

function HeroFigure({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'min-w-0 border-border px-5 py-5 max-sm:not-first:border-t sm:px-9 sm:not-first:border-l max-sm:[&:nth-child(3)]:border-l',
        className,
      )}
    >
      <dt className="mb-2 text-label font-medium text-subtle">{label}</dt>
      <dd className="text-fg">{children}</dd>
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

/**
 * Verified-signature seal: a static SVG rosette (no motion on first paint).
 * The ring text repeats the signature scheme; the centre carries the version.
 */
function Seal({ valid, version, ring, label }: { valid: boolean; version: number; ring: string; label: string }) {
  const tone = valid ? 'var(--success)' : 'var(--danger)'
  const text = `${ring} · ${ring} · `
  return (
    <figure className="relative size-[148px]" aria-label={label} role="img">
      <svg viewBox="0 0 148 148" className="size-full" aria-hidden>
        <defs>
          <path id="pp-seal-ring" d="M74,74 m-55,0 a55,55 0 1,1 110,0 a55,55 0 1,1 -110,0" />
          <radialGradient id="pp-seal-fill" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor={`color-mix(in oklab, ${tone} 14%, var(--surface))`} />
            <stop offset="100%" stopColor="var(--surface)" />
          </radialGradient>
        </defs>
        <circle
          cx="74"
          cy="74"
          r="72"
          fill="url(#pp-seal-fill)"
          stroke={`color-mix(in oklab, ${tone} 35%, transparent)`}
        />
        <circle
          cx="74"
          cy="74"
          r="66"
          fill="none"
          stroke={`color-mix(in oklab, ${tone} 22%, transparent)`}
          strokeDasharray="1 3"
        />
        <circle cx="74" cy="74" r="44" fill="var(--surface)" stroke={`color-mix(in oklab, ${tone} 40%, transparent)`} />
        <text fill={tone} style={{ fontFamily: 'var(--font-mono-stack)', fontSize: '8.2px', letterSpacing: '0.18em' }}>
          <textPath href="#pp-seal-ring" startOffset="0">
            {text.toUpperCase()}
          </textPath>
        </text>
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="flex flex-col items-center" style={{ color: tone }}>
          {valid ? (
            <ShieldCheck aria-hidden size={26} strokeWidth={1.75} />
          ) : (
            <ShieldAlert aria-hidden size={26} strokeWidth={1.75} />
          )}
          <span className="mt-1 font-mono text-[11px] font-medium tabular-nums">v{version}</span>
        </div>
      </div>
    </figure>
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
