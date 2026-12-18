import type { Metadata } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { CalendarDays, CheckCircle2, Eraser, Eye, Factory, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react'
import { AeiforoLogo, BrandTile, SmartEsgLogo } from '@/components/brand'
import { Badge } from '@/components/ui'
import { LocaleToggle } from '@/app/trial/locale-toggle'
import { getSession } from '@/server/auth/session'
import { COUNTRY_CODES, EU_COUNTRY_CODES, cleanSlug } from '@/server/services/leads'
import { INDUSTRY_ROLES, SANDBOX_DAYS, TEAM_SIZES } from '@/server/services/sandbox'
import { SignupWizard, type CountryOption } from './signup-form'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('sandbox.signup.meta')
  return { title: t('title'), description: t('description') }
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
const PARTNER_NAMES: Record<string, string> = { smartesg: 'SmartESG', aeiforo: 'Aeiforo' }

function countryOptions(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: 'region' })
  const opt = (code: string): CountryOption => ({ code, label: names.of(code) ?? code })
  const byLabel = (a: CountryOption, b: CountryOption) => a.label.localeCompare(b.label, locale)
  const rest = COUNTRY_CODES.filter((c) => c !== 'CN')
  return {
    china: [opt('CN')],
    eu: rest
      .filter((c) => EU_COUNTRY_CODES.has(c))
      .map(opt)
      .sort(byLabel),
    other: rest
      .filter((c) => !EU_COUNTRY_CODES.has(c))
      .map(opt)
      .sort(byLabel),
  }
}

const POINTS: { key: 'own' | 'mill' | 'viewAs' | 'clear'; icon: LucideIcon }[] = [
  { key: 'own', icon: ShieldCheck },
  { key: 'mill', icon: Factory },
  { key: 'viewAs', icon: Eye },
  { key: 'clear', icon: Eraser },
]

export default async function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const [t, locale, session] = await Promise.all([getTranslations('sandbox.signup'), getLocale(), getSession()])
  const partner = cleanSlug(first(sp.partner), 40)
  const source = cleanSlug(first(sp.source) ?? first(sp.utm_source), 80)
  const partnerName = partner ? (PARTNER_NAMES[partner] ?? partner) : null
  const deleted = first(sp.deleted) === '1'

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* ── Pitch ─────────────────────────────────────────────────────────── */}
      <aside
        data-theme="dark"
        className="relative flex flex-col bg-canvas steel-texture text-fg lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 sm:px-10 sm:pt-9">
          <BrandTile variant="hero" href="/" />
        </div>
        <div className="flex max-w-xl flex-1 flex-col justify-center gap-8 px-6 py-10 sm:px-10 lg:py-12">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge icon={Sparkles}>{t('badge')}</Badge>
              {partnerName ? <Badge tone="info">{t('via', { partner: partnerName })}</Badge> : null}
            </div>
            <p className="eyebrow">{t('eyebrow')}</p>
            <h1 className="display-lg text-balance text-fg">{t('headline')}</h1>
            <p className="max-w-lg text-[15px] leading-relaxed text-pretty text-muted">{t('lede')}</p>
          </div>
          <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {POINTS.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-control border border-border bg-surface-2 text-muted">
                  <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="heading-sm text-fg">{t(`points.${key}.title`)}</span>
                  <span className="text-caption text-muted">{t(`points.${key}.body`)}</span>
                </span>
              </li>
            ))}
          </ul>
          <ul className="flex flex-wrap gap-2 border-t border-border pt-6">
            {(['days', 'free', 'install'] as const).map((k) => (
              <li
                key={k}
                className="inline-flex h-8 items-center gap-2 rounded-full border border-border bg-surface/60 px-3 text-caption text-fg tabular-nums"
              >
                {k === 'days' ? (
                  <CalendarDays className="size-3.5 text-subtle" aria-hidden />
                ) : (
                  <CheckCircle2 className="size-3.5 text-subtle" aria-hidden />
                )}
                {t(`chips.${k}`, { days: SANDBOX_DAYS })}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* ── Form ──────────────────────────────────────────────────────────── */}
      <main className="flex min-w-0 flex-col px-4 py-6 sm:px-8 lg:px-12 lg:py-9">
        <div className="mx-auto mb-6 flex w-full max-w-[620px] items-center justify-end gap-3 text-caption text-muted">
          <span className="hidden sm:inline">{t('haveAccount')}</span>
          <Link href="/login" className="font-medium text-fg underline-offset-4 hover:underline">
            {t('signIn')}
          </Link>
          <span className="h-4 w-px bg-border" aria-hidden />
          <LocaleToggle />
        </div>

        <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col gap-4">
          {deleted ? (
            <p
              role="status"
              className="rounded-control border border-success/25 bg-success-soft px-3 py-2.5 text-[13px] text-success"
            >
              {t('deletedNotice')}
            </p>
          ) : null}
          {session ? (
            <p className="rounded-control border border-border bg-surface-2/60 px-3 py-2.5 text-[13px] text-muted">
              {t('signedInAs', { email: session.email })}{' '}
              <Link href="/console" className="font-medium text-fg underline-offset-4 hover:underline">
                {t('goToConsole')}
              </Link>
            </p>
          ) : null}
          <SignupWizard
            partner={partner}
            source={source}
            renderedAt={Date.now()}
            countries={countryOptions(locale)}
            industryRoles={INDUSTRY_ROLES}
            teamSizes={TEAM_SIZES}
            days={SANDBOX_DAYS}
          />
        </div>

        <footer className="mx-auto mt-10 flex w-full max-w-[620px] flex-col items-center gap-3 border-t border-border pt-6 text-center">
          <p className="sr-only">{`Fe Trail · ${t('credit.poweredBy')} Aeiforo · ${t('credit.partnership')} SmartESG`}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-muted" aria-hidden>
            <span className="inline-flex items-center gap-2.5">
              <span className="text-label text-subtle">{t('credit.poweredBy')}</span>
              <AeiforoLogo decorative className="h-[18px] transition-colors hover:text-fg" />
            </span>
            <span className="h-4 w-px bg-border" />
            <span className="inline-flex items-center gap-2.5">
              <span className="text-label text-subtle">{t('credit.partnership')}</span>
              <SmartEsgLogo decorative className="h-[18px] transition-colors hover:text-fg" />
            </span>
          </div>
          <p className="text-label text-subtle">{t('credit.fictional')}</p>
        </footer>
      </main>
    </div>
  )
}
