import {
  ArrowRight,
  BadgeCheck,
  Boxes,
  Check,
  FileCheck2,
  Fingerprint,
  Globe2,
  Languages,
  Layers3,
  ScrollText,
  ShieldCheck,
  Truck,
  Workflow,
} from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { BrandTile } from '@/components/brand/brand-tile'
import { FeMark } from '@/components/brand/fe-mark'
import { AeiforoLogo, SmartEsgLogo } from '@/components/brand/partner-logos'
import { SteelTexture } from '@/components/brand/steel-texture'
import { Wordmark } from '@/components/brand/wordmark'
import { LocaleSwitch } from '@/components/shell/locale-switch'
import { ButtonLink } from '@/components/ui/button'
import { ATTRIBUTES, DATA_SETS, DATA_SET_VERSIONS } from '@/domain/datasets'
import { pick } from '@/lib/i18n-text'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('landing')
  return { title: { absolute: `Fe Trail · ${t('metaTitle')}` } }
}

const PILOTS = ['Zaporizhstal', 'Catena-X', 'SSAB', 'thyssenkrupp Rasselstein', 'CISA EPD']

export default async function LandingPage() {
  const [t, tb, tc, locale] = await Promise.all([
    getTranslations('landing'),
    getTranslations('common.brand'),
    getTranslations('common.app'),
    getLocale(),
  ])

  const steps = [
    { key: 'catalogue', icon: Boxes },
    { key: 'suppliers', icon: Truck },
    { key: 'process', icon: Workflow },
    { key: 'passport', icon: FileCheck2 },
  ] as const

  const chinaEu = [
    { key: 'bilingual', icon: Languages },
    { key: 'identifiers', icon: Fingerprint },
    { key: 'grades', icon: Layers3 },
    { key: 'china', icon: Globe2 },
    { key: 'certificates', icon: ScrollText },
    { key: 'tiers', icon: ShieldCheck },
  ] as const

  const cbamFields = ATTRIBUTES.filter((a) => a.group === 'cbam')

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      {/* ── Top nav ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 rounded-control" aria-label={tb('tileLabel')}>
            <FeMark size={30} />
            <Wordmark className="text-[21px]" />
          </Link>
          <nav aria-label={t('nav.label')} className="hidden flex-1 justify-center md:flex">
            <ul className="flex items-center gap-1 text-[13px] text-muted">
              {(
                [
                  ['#how', 'howItWorks'],
                  ['#data-sets', 'dataSets'],
                  ['#cbam', 'cbam'],
                  ['#china-eu', 'chinaEu'],
                ] as const
              ).map(([href, key]) => (
                <li key={key}>
                  <a
                    href={href}
                    className="rounded-control px-3 py-2 transition-colors hover:bg-surface-2 hover:text-fg"
                  >
                    {t(`nav.${key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <LocaleSwitch className="hidden sm:inline-flex" />
            <ButtonLink href="/login" variant="ghost" size="sm">
              {t('nav.signIn')}
            </ButtonLink>
            <ButtonLink href="/trial" size="sm">
              {t('nav.startTrial')}
            </ButtonLink>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_70%_0%,var(--accent-soft),transparent_70%)]"
          />
          <div className="relative mx-auto grid max-w-[1200px] items-center gap-14 px-5 pt-16 pb-20 sm:px-8 lg:grid-cols-12 lg:pt-24 lg:pb-28">
            <div className="lg:col-span-7">
              <p className="mb-5 eyebrow">{t('hero.eyebrow')}</p>
              <h1 className="display-lg text-balance text-fg sm:display-xl lg:text-[calc(68px*var(--display-scale))]">
                {t('hero.title1')}
                <br />
                <span className="text-muted italic">{t('hero.title2')}</span>
              </h1>
              <p className="mt-6 max-w-[580px] text-[17px] leading-relaxed text-pretty text-muted">{t('hero.lead')}</p>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <ButtonLink href="/trial" size="lg">
                  {t('hero.primary')}
                  <ArrowRight aria-hidden />
                </ButtonLink>
                <ButtonLink href="/login" size="lg" variant="secondary">
                  {t('hero.secondary')}
                </ButtonLink>
              </div>
              <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-caption text-muted">
                {(['bilingual', 'china', 'signed'] as const).map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <Check className="size-3.5 text-accent" strokeWidth={2.25} aria-hidden />
                    {t(`hero.facts.${k}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-5">
              <div
                data-theme="dark"
                className="relative overflow-hidden rounded-[16px] border border-border bg-canvas p-8 text-fg shadow-lg sm:p-10"
                style={{ '--tile-bg': 'var(--canvas)' } as CSSProperties}
              >
                <SteelTexture />
                <div className="relative">
                  <BrandTile variant="hero" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Pilot references ──────────────────────────────────────────── */}
        <section aria-labelledby="pilots" className="border-y border-border bg-surface/60">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-8 sm:px-8 lg:flex-row lg:items-center lg:gap-10">
            <p id="pilots" className="shrink-0 eyebrow">
              {t('pilots.label')}
            </p>
            <ul className="flex flex-wrap items-center gap-x-8 gap-y-2">
              {PILOTS.map((p) => (
                <li key={p} className="font-serif text-[20px] font-light tracking-[-0.01em] text-muted">
                  {p}
                </li>
              ))}
            </ul>
            <p className="text-label text-subtle lg:ml-auto lg:max-w-[220px] lg:text-right">{t('pilots.note')}</p>
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────────── */}
        <section id="how" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8">
          <SectionHeading eyebrow={t('how.eyebrow')} title={t('how.title')} />
          <ol className="mt-12 grid gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ key, icon: Icon }, i) => (
              <li key={key} className="flex flex-col gap-4 bg-surface p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-label text-subtle">0{i + 1}</span>
                  <Icon className="size-[18px] text-accent" strokeWidth={1.75} aria-hidden />
                </div>
                <h3 className="mt-6 heading-md text-fg">{t(`how.steps.${key}.title`)}</h3>
                <p className="text-muted">{t(`how.steps.${key}.body`)}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Data sets ─────────────────────────────────────────────────── */}
        <section id="data-sets" className="scroll-mt-20 border-t border-border bg-surface-2/50">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
            <SectionHeading eyebrow={t('dataSets.eyebrow')} title={t('dataSets.title')} lead={t('dataSets.lead')} />
            <div className="mt-12 grid gap-4 lg:grid-cols-3">
              {DATA_SET_VERSIONS.map((v, i) => {
                const ds = DATA_SETS[v]
                const prev = i > 0 ? DATA_SET_VERSIONS[i - 1] : undefined
                return (
                  <article key={v} className="flex flex-col card-surface p-7">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="display-lg text-fg tabular-nums">{v}</p>
                      <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-label text-muted tabular-nums">
                        {ds.attributes.length}
                      </span>
                    </div>
                    <h3 className="mt-5 heading-md text-fg">{pick(locale, ds.name, ds.nameZh)}</h3>
                    <p className="mt-2 flex-1 text-muted">{pick(locale, ds.summary, ds.summaryZh)}</p>
                    <p className="mt-6 border-t border-border pt-4 text-label text-subtle">
                      {prev
                        ? t('dataSets.superset', { version: `${t('dataSets.version')} ${prev}` })
                        : `${t('dataSets.version')} ${v}`}
                    </p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* ── CBAM ──────────────────────────────────────────────────────── */}
        <section
          id="cbam"
          className="mx-auto grid max-w-[1200px] scroll-mt-20 gap-12 px-5 py-24 sm:px-8 lg:grid-cols-12"
        >
          <div className="lg:col-span-6">
            <SectionHeading eyebrow={t('cbam.eyebrow')} title={t('cbam.title')} lead={t('cbam.lead')} />
            <ul className="mt-8 flex flex-col gap-3">
              {(['perHeat', 'precursors', 'actualDefault', 'export'] as const).map((k) => (
                <li key={k} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                    <Check className="size-3" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span className="text-fg">{t(`cbam.points.${k}`)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-6">
            <div className="overflow-hidden card-surface">
              <p className="border-b border-border bg-surface-2/60 px-5 py-3 text-label font-medium text-subtle">
                {t('cbam.fieldsTitle')}
              </p>
              <ul className="divide-y divide-border">
                {cbamFields.map((a) => (
                  <li key={a.key} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-fg">{pick(locale, a.label, a.labelZh)}</p>
                      <p className="truncate font-mono text-label text-subtle">{a.key}</p>
                    </div>
                    {a.unit ? <span className="shrink-0 text-caption text-muted tabular-nums">{a.unit}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── China & EU ────────────────────────────────────────────────── */}
        <section id="china-eu" className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
            <SectionHeading eyebrow={t('chinaEu.eyebrow')} title={t('chinaEu.title')} />
            <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {chinaEu.map(({ key, icon: Icon }) => (
                <div key={key} className="flex flex-col gap-3 border-t border-border pt-6">
                  <Icon className="size-[18px] text-accent" strokeWidth={1.75} aria-hidden />
                  <h3 className="heading-sm text-fg">{t(`chinaEu.items.${key}.title`)}</h3>
                  <p className="text-muted">{t(`chinaEu.items.${key}.body`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA band ──────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-5 pb-24 sm:px-8">
          <div
            data-theme="dark"
            className="relative overflow-hidden rounded-[16px] border border-border bg-canvas px-8 py-14 text-fg sm:px-14 sm:py-16"
          >
            <SteelTexture />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-[620px]">
                <BadgeCheck className="mb-6 size-6 text-accent" strokeWidth={1.5} aria-hidden />
                <h2 className="display-lg text-balance text-fg">{t('cta.title')}</h2>
                <p className="mt-4 text-[16px] leading-relaxed text-muted">{t('cta.lead')}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/trial" size="lg">
                  {t('cta.primary')}
                  <ArrowRight aria-hidden />
                </ButtonLink>
                <ButtonLink href="/trial?kind=full_platform" size="lg" variant="secondary">
                  {t('cta.secondary')}
                </ButtonLink>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <footer className="border-t border-border bg-surface/60">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4">
            <Link href="/" className="flex w-fit items-center gap-2.5 rounded-control" aria-label="Fe Trail">
              <FeMark size={28} />
              <Wordmark className="text-[20px]" />
            </Link>
            <p className="max-w-md text-caption text-muted">{tc('legal')}</p>
          </div>
          <div className="flex flex-col gap-4 lg:items-end">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-label text-muted">
              <span className="inline-flex items-center gap-2">
                <span className="text-subtle">{tb('poweredBy')}</span>
                <AeiforoLogo className="h-5" />
              </span>
              <span className="h-4 w-px bg-border" aria-hidden />
              <span className="inline-flex items-center gap-2">
                <span className="text-subtle">{tb('inPartnershipWith')}</span>
                <SmartEsgLogo className="h-5" />
              </span>
            </div>
            <div className="flex items-center gap-4">
              <LocaleSwitch />
              <p className="text-label text-subtle">{t('footer.rights', { year: new Date().getFullYear() })}</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

function SectionHeading({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: string }) {
  return (
    <div className="max-w-[720px]">
      <p className="mb-4 eyebrow">{eyebrow}</p>
      <h2 className="display-md text-balance text-fg sm:display-lg">{title}</h2>
      {lead ? <p className="mt-5 text-[16px] leading-relaxed text-pretty text-muted">{lead}</p> : null}
    </div>
  )
}
