import type { Metadata } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import {
  BadgeCheck,
  CalendarDays,
  Factory,
  FileSpreadsheet,
  Layers,
  Package,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { AeiforoLogo, BrandTile, SmartEsgLogo } from '@/components/brand'
import { Badge } from '@/components/ui'
import {
  COMPANY_SIZES,
  COUNTRY_CODES,
  EU_COUNTRY_CODES,
  PRODUCT_INTERESTS,
  SUPPLIER_COUNTS,
  cleanSlug,
} from '@/server/services/leads'
import { LocaleToggle } from './locale-toggle'
import { TrialExperience, type CountryOption } from './trial-form'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('trial.meta')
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

const POINTS: { key: 'trace' | 'cbam' | 'suppliers' | 'signed'; icon: LucideIcon }[] = [
  { key: 'trace', icon: Layers },
  { key: 'cbam', icon: FileSpreadsheet },
  { key: 'suppliers', icon: Factory },
  { key: 'signed', icon: ShieldCheck },
]

const LIMITS: { key: 'days' | 'products' | 'passports' | 'suppliers'; icon: LucideIcon }[] = [
  { key: 'days', icon: CalendarDays },
  { key: 'products', icon: Package },
  { key: 'passports', icon: BadgeCheck },
  { key: 'suppliers', icon: Users },
]

export default async function TrialPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const [t, locale] = await Promise.all([getTranslations('trial'), getLocale()])
  const kind = first(sp.kind) === 'full_platform' || first(sp.kind) === 'full' ? 'full_platform' : 'trial'
  const partner = cleanSlug(first(sp.partner), 40)
  const source = cleanSlug(first(sp.source) ?? first(sp.utm_source), 80)
  const partnerName = partner ? (PARTNER_NAMES[partner] ?? partner) : null

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* ── Pitch (Obsidian brand panel) ─────────────────────────────────── */}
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

          <div className="flex flex-col gap-3 border-t border-border pt-6">
            <p className="text-label font-medium text-subtle">{t('includesTitle')}</p>
            <ul className="flex flex-wrap gap-2">
              {LIMITS.map(({ key, icon: Icon }) => (
                <li
                  key={key}
                  className="inline-flex h-8 items-center gap-2 rounded-full border border-border bg-surface/60 px-3 text-caption text-fg tabular-nums"
                >
                  <Icon className="size-3.5 text-subtle" aria-hidden />
                  {t(`limits.${key}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      {/* ── Form ─────────────────────────────────────────────────────────── */}
      <main className="flex min-w-0 flex-col px-4 py-6 sm:px-8 lg:px-12 lg:py-9">
        <div className="mx-auto mb-6 flex w-full max-w-[620px] items-center justify-end gap-3 text-caption text-muted">
          <span className="hidden sm:inline">{t('signIn')}</span>
          <Link href="/login" className="font-medium text-fg underline-offset-4 hover:underline">
            {t('signInLink')}
          </Link>
          <span className="h-4 w-px bg-border" aria-hidden />
          <LocaleToggle />
        </div>

        <div className="mx-auto w-full max-w-[620px] flex-1">
          <TrialExperience
            initialKind={kind}
            partner={partner}
            source={source}
            renderedAt={Date.now()}
            countries={countryOptions(locale)}
            productOptions={PRODUCT_INTERESTS}
            companySizes={COMPANY_SIZES}
            supplierCounts={SUPPLIER_COUNTS}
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
          <p className="text-label text-subtle">{t('credit.legal')}</p>
        </footer>
      </main>
    </div>
  )
}
