import {
  ArrowRight,
  BadgeCheck,
  Boxes,
  Check,
  FileCheck2,
  Fingerprint,
  Globe2,
  KeyRound,
  Languages,
  Layers3,
  QrCode,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Truck,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { FeMark } from '@/components/brand/fe-mark'
import { AeiforoLogo, SmartEsgLogo } from '@/components/brand/partner-logos'
import { Wordmark } from '@/components/brand/wordmark'
import { BorderBeam, DotBackground, FadeIn, Glow, GridBackground, Marquee, SpotlightCard } from '@/components/motion'
import { LocaleSwitch } from '@/components/shell/locale-switch'
import { ButtonLink } from '@/components/ui/button'
import { ATTRIBUTES, DATA_SETS, DATA_SET_VERSIONS } from '@/domain/datasets'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { NetworkBeams } from './_landing/network-beams'
import { ProductPreview } from './_landing/product-preview'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('landing')
  return { title: { absolute: `Fe Trail · ${t('metaTitle')}` } }
}

const STANDARDS = [
  'espr',
  'cbam',
  'en10204',
  'grades',
  'uscc',
  'bpn',
  'jcs',
  'ed25519',
  'qr',
  'tiers',
  'audit',
] as const

export default async function LandingPage() {
  const [t, tb, tc, tr, locale] = await Promise.all([
    getTranslations('landing'),
    getTranslations('common.brand'),
    getTranslations('common.app'),
    getTranslations('common.routes'),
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
  const year = new Date().getFullYear()

  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas text-fg">
      {/* ── Top nav ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-border/60 glass">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 rounded-control" aria-label={tb('tileLabel')}>
            <FeMark size={30} />
            <Wordmark className="text-[21px]" />
          </Link>
          <nav aria-label={t('nav.label')} className="hidden flex-1 justify-center md:flex">
            <ul className="flex items-center gap-1 text-[13.5px] text-muted">
              {(
                [
                  ['#product', 'product'],
                  ['#how', 'howItWorks'],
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
            <ButtonLink href="/signup" size="sm">
              {t('nav.startFree')}
            </ButtonLink>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section className="relative isolate">
          <GridBackground size={56} fade="top" className="-z-10 h-[760px] opacity-70" />
          <Glow tone="mixed" className="-top-56 left-1/2 -z-10 -translate-x-1/2" />
          <div className="mx-auto flex max-w-[1200px] flex-col items-center px-5 pt-16 text-center sm:px-8 lg:pt-24">
            <FadeIn immediate>
              <a
                href="#product"
                className="group inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 py-1 pr-3 pl-1 text-[13px] text-muted shadow-xs backdrop-blur transition-colors hover:text-fg"
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent">
                  <Sparkles className="size-3" aria-hidden />
                  {t('hero.badge')}
                </span>
                {t('hero.badgeText')}
                <ArrowRight
                  className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden
                />
              </a>
            </FadeIn>
            <FadeIn immediate delay={0.06}>
              <h1 className="mt-7 display-lg text-balance text-fg max-sm:text-[calc(38px*var(--display-scale))] sm:display-xl lg:text-[calc(76px*var(--display-scale))] lg:leading-[1.02]">
                {t('hero.title1')}
                <br />
                <span className="bg-[linear-gradient(100deg,var(--fg)_10%,var(--accent)_55%,var(--ember)_110%)] bg-clip-text text-transparent italic">
                  {t('hero.title2')}
                </span>
              </h1>
            </FadeIn>
            <FadeIn immediate delay={0.12}>
              <p className="mx-auto mt-6 max-w-[640px] text-[17px] leading-relaxed text-pretty text-muted">
                {t('hero.lead')}
              </p>
            </FadeIn>
            <FadeIn immediate delay={0.18} className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <ButtonLink href="/signup" size="lg">
                {t('hero.primary')}
                <ArrowRight aria-hidden />
              </ButtonLink>
              <ButtonLink href="/trial" size="lg" variant="secondary">
                {t('hero.secondary')}
              </ButtonLink>
            </FadeIn>
            <FadeIn immediate delay={0.22}>
              <p className="mt-4 text-label text-subtle">{t('hero.note')}</p>
            </FadeIn>
          </div>

          <FadeIn immediate delay={0.3} y={24} className="relative mx-auto mt-14 max-w-[1080px] px-5 sm:px-8">
            <div
              aria-hidden
              className="absolute inset-x-10 -top-6 bottom-10 -z-10 rounded-[32px] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--accent)_16%,transparent),transparent_70%)] blur-2xl"
            />
            <ProductPreview />
          </FadeIn>

          <ul className="mx-auto mt-10 flex max-w-[1200px] flex-wrap justify-center gap-x-7 gap-y-2 px-5 text-caption text-muted sm:px-8">
            {(['bilingual', 'china', 'signed'] as const).map((k) => (
              <li key={k} className="flex items-center gap-2">
                <Check className="size-3.5 text-accent" strokeWidth={2.25} aria-hidden />
                {t(`hero.facts.${k}`)}
              </li>
            ))}
          </ul>
        </section>

        {/* ── Standards marquee ─────────────────────────────────────────── */}
        <section aria-labelledby="standards" className="mt-16 border-y border-border bg-surface/50 py-7">
          <p id="standards" className="mb-5 px-5 text-center eyebrow">
            {t('standards.label')}
          </p>
          <Marquee
            duration={48}
            gap="0.75rem"
            className="[mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]"
          >
            {STANDARDS.map((k) => (
              <span
                key={k}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-[13px] whitespace-nowrap text-muted shadow-xs"
              >
                <span className="size-1.5 rounded-full bg-accent/70" aria-hidden />
                {t(`standards.items.${k}`)}
              </span>
            ))}
          </Marquee>
        </section>

        {/* ── Bento ─────────────────────────────────────────────────────── */}
        <section id="product" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8 lg:py-28">
          <SectionHeading eyebrow={t('bento.eyebrow')} title={t('bento.title')} lead={t('bento.lead')} center />
          <div className="mt-14 grid gap-4 lg:grid-cols-12">
            {/* Passports */}
            <BentoCard
              className="lg:col-span-7"
              icon={QrCode}
              title={t('bento.passports.title')}
              body={t('bento.passports.body')}
            >
              <PassportMini
                classNote={t('bento.passports.classNote')}
                rows={[
                  [t('preview.heat'), 'H26-3K1187'],
                  [t('preview.grade'), 'S355JR / Q355B'],
                  [t('preview.route'), tr('bf_bof')],
                  [t('preview.pcf'), '1.42 tCO₂e/t'],
                ]}
              />
            </BentoCard>

            {/* Supplier network */}
            <BentoCard
              className="lg:col-span-5"
              icon={Truck}
              title={t('bento.network.title')}
              body={t('bento.network.body')}
            >
              <div className="relative overflow-hidden rounded-[12px] border border-border bg-surface-2/50 px-4 py-5">
                <DotBackground size={14} fade="radial" className="opacity-60" />
                <NetworkBeams
                  labels={{
                    ore: t('bento.network.ore'),
                    pellets: t('bento.network.pellets'),
                    scrap: t('bento.network.scrap'),
                    mill: t('bento.network.mill'),
                    buyer: t('bento.network.buyer'),
                  }}
                />
              </div>
            </BentoCard>

            {/* RBAC */}
            <BentoCard
              className="lg:col-span-5"
              icon={KeyRound}
              title={t('bento.rbac.title')}
              body={t('bento.rbac.body')}
            >
              <RbacMatrix
                roles={(['owner', 'compliance', 'supplier', 'verifier'] as const).map((r) =>
                  t(`bento.rbac.roles.${r}`),
                )}
                perms={(['publish', 'review', 'submit'] as const).map((p) => t(`bento.rbac.perms.${p}`))}
                granted={t('bento.rbac.granted')}
                denied={t('bento.rbac.denied')}
              />
            </BentoCard>

            {/* Copilot */}
            <BentoCard
              className="lg:col-span-7"
              icon={Sparkles}
              title={t('bento.copilot.title')}
              chip={t('bento.copilot.beta')}
              body={t('bento.copilot.body')}
              beam
            >
              <div className="flex flex-col gap-3 rounded-[12px] border border-border bg-surface-2/50 p-4">
                <p className="ml-auto max-w-[85%] rounded-[12px] rounded-br-[4px] bg-[linear-gradient(180deg,var(--accent-hi),var(--accent))] px-3.5 py-2 text-[13.5px] text-white shadow-sm">
                  {t('bento.copilot.question')}
                </p>
                <div className="flex max-w-[92%] gap-2.5">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface text-accent shadow-xs">
                    <Sparkles className="size-3.5" aria-hidden />
                  </span>
                  <div className="rounded-[12px] rounded-tl-[4px] border border-border bg-surface px-3.5 py-2.5 text-[13.5px] text-fg shadow-xs">
                    <p>{t('bento.copilot.answer')}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-label text-subtle">
                      <ScrollText className="size-3.5" aria-hidden />
                      {t('bento.copilot.source')}
                    </p>
                    <span className="mt-3 inline-flex h-7 items-center rounded-control border border-border bg-surface-2 px-2.5 text-[12.5px] font-medium text-fg">
                      {t('bento.copilot.action')}
                    </span>
                  </div>
                </div>
                <p className="text-center text-[11.5px] text-subtle">{t('bento.copilot.disclaimer')}</p>
              </div>
            </BentoCard>

            {/* Bilingual */}
            <BentoCard
              className="lg:col-span-12"
              icon={Languages}
              title={t('bento.bilingual.title')}
              body={t('bento.bilingual.body')}
              horizontal
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[12px] border border-border bg-surface-2/50 px-5 py-4">
                  <p className="eyebrow">EN</p>
                  <p className="mt-2 font-serif text-[26px] leading-tight text-fg">{t('bento.bilingual.sampleEn')}</p>
                  <p className="mt-1 font-mono text-label text-subtle">S355JR · EN 10025-2</p>
                </div>
                <div className="rounded-[12px] border border-border bg-surface-2/50 px-5 py-4" lang="zh-CN">
                  <p className="eyebrow">中文</p>
                  <p className="mt-2 font-serif text-[26px] leading-tight text-fg">{t('bento.bilingual.sampleZh')}</p>
                  <p className="mt-1 font-mono text-label text-subtle">Q355B · GB/T 1591</p>
                </div>
              </div>
            </BentoCard>
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────────── */}
        <section id="how" className="scroll-mt-20 border-t border-border bg-surface/40">
          <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
            <SectionHeading eyebrow={t('how.eyebrow')} title={t('how.title')} />
            <ol className="relative mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <span
                aria-hidden
                className="absolute top-[27px] right-[12%] left-[12%] hidden h-px bg-[linear-gradient(90deg,transparent,var(--border-strong),transparent)] lg:block"
              />
              {steps.map(({ key, icon: Icon }, i) => (
                <li key={key} className="relative flex flex-col gap-3">
                  <span className="relative grid size-14 place-items-center rounded-[14px] border border-border bg-surface text-accent shadow-sm">
                    <Icon className="size-[22px]" strokeWidth={1.6} aria-hidden />
                    <span className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-fg font-mono text-[10.5px] font-semibold text-canvas">
                      {i + 1}
                    </span>
                  </span>
                  <h3 className="mt-3 heading-md text-fg">{t(`how.steps.${key}.title`)}</h3>
                  <p className="text-muted">{t(`how.steps.${key}.body`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Data sets ─────────────────────────────────────────────────── */}
        <section id="data-sets" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8">
          <SectionHeading eyebrow={t('dataSets.eyebrow')} title={t('dataSets.title')} lead={t('dataSets.lead')} />
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {DATA_SET_VERSIONS.map((v, i) => {
              const ds = DATA_SETS[v]
              const prev = i > 0 ? DATA_SET_VERSIONS[i - 1] : undefined
              const last = i === DATA_SET_VERSIONS.length - 1
              return (
                <article
                  key={v}
                  className={cn('relative flex flex-col overflow-hidden card-surface p-7', last && 'gradient-border')}
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-[44px] leading-none font-semibold tracking-[-0.04em] text-fg tabular-nums">
                      {v}
                    </p>
                    <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-label text-muted tabular-nums">
                      {t('dataSets.attributes', { count: ds.attributes.length })}
                    </span>
                  </div>
                  <div className="mt-5 flex gap-1" aria-hidden>
                    {DATA_SET_VERSIONS.map((_, j) => (
                      <span key={j} className={cn('h-1 flex-1 rounded-full', j <= i ? 'bg-accent' : 'bg-border')} />
                    ))}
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
        </section>

        {/* ── CBAM ──────────────────────────────────────────────────────── */}
        <section id="cbam" className="scroll-mt-20 border-t border-border bg-surface/40">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-12 lg:items-center">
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
              <div className="overflow-hidden card-surface shadow-lg">
                <p className="flex items-center gap-2 border-b border-border bg-surface-2/60 px-5 py-3 text-label font-medium text-muted">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  {t('cbam.fieldsTitle')}
                </p>
                <ul className="divide-y divide-border">
                  {cbamFields.map((a) => (
                    <li key={a.key} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-fg">{pick(locale, a.label, a.labelZh)}</p>
                        <p className="truncate font-mono text-label text-subtle">{a.key}</p>
                      </div>
                      {a.unit ? (
                        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[11.5px] text-muted">
                          {a.unit}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── China & EU ────────────────────────────────────────────────── */}
        <section id="china-eu" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8">
          <SectionHeading eyebrow={t('chinaEu.eyebrow')} title={t('chinaEu.title')} />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {chinaEu.map(({ key, icon: Icon }) => (
              <SpotlightCard key={key} className="flex flex-col gap-3 p-6">
                <span className="grid size-9 place-items-center rounded-[10px] border border-border bg-surface-2 text-accent">
                  <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className="mt-2 heading-sm text-fg">{t(`chinaEu.items.${key}.title`)}</h3>
                <p className="text-muted">{t(`chinaEu.items.${key}.body`)}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* ── CTA band ──────────────────────────────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-5 pb-24 sm:px-8">
          <div
            data-theme="dark"
            className="relative isolate overflow-hidden rounded-[20px] border border-border bg-canvas px-8 py-14 text-fg shadow-xl sm:px-14 sm:py-16"
          >
            <GridBackground size={44} fade="radial" className="-z-10 opacity-60" />
            <Glow tone="mixed" className="-top-64 -right-40 -z-10" />
            <BorderBeam size={180} duration={10} radius={20} />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-[620px]">
                <BadgeCheck className="mb-6 size-7 text-accent" strokeWidth={1.5} aria-hidden />
                <h2 className="text-[calc(40px*var(--display-scale))] leading-[1.08] font-semibold tracking-[-0.032em] text-balance text-fg">
                  {t('cta.title')}
                </h2>
                <p className="mt-4 text-[16px] leading-relaxed text-muted">{t('cta.lead')}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/signup" size="lg">
                  {t('cta.primary')}
                  <ArrowRight aria-hidden />
                </ButtonLink>
                <ButtonLink href="/trial" size="lg" variant="secondary">
                  {t('cta.secondary')}
                </ButtonLink>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <footer className="border-t border-border bg-surface/60">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <Link href="/" className="flex w-fit items-center gap-2.5 rounded-control" aria-label={tb('tileLabel')}>
              <FeMark size={28} />
              <Wordmark className="text-[20px]" />
            </Link>
            <p className="max-w-sm text-caption text-muted">{t('footer.tagline')}</p>
            <LocaleSwitch className="w-fit" />
          </div>
          <FooterLinks
            className="lg:col-span-2"
            title={t('footer.product')}
            links={[
              ['#product', t('nav.product')],
              ['#how', t('nav.howItWorks')],
              ['#cbam', t('nav.cbam')],
              ['#china-eu', t('nav.chinaEu')],
            ]}
          />
          <FooterLinks
            className="lg:col-span-2"
            title={t('footer.company')}
            links={[
              ['/signup', t('nav.startFree')],
              ['/trial', t('cta.secondary')],
              ['/login', t('nav.signIn')],
            ]}
          />
          <div className="flex flex-col gap-3 lg:col-span-3 lg:items-end">
            <span className="text-label text-subtle">{tb('poweredBy')}</span>
            <AeiforoLogo className="h-6" />
            <span className="mt-2 text-label text-subtle">{tb('inPartnershipWith')}</span>
            <SmartEsgLogo className="h-6" />
          </div>
        </div>
        <div className="border-t border-border">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-5 py-5 text-label text-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p>{tc('legal')}</p>
            <p>{t('footer.rights', { year })}</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

/* ── pieces ───────────────────────────────────────────────────────────── */

function SectionHeading({
  eyebrow,
  title,
  lead,
  center,
}: {
  eyebrow: string
  title: string
  lead?: string
  center?: boolean
}) {
  return (
    <div className={cn('max-w-[720px]', center && 'mx-auto text-center')}>
      <p className="mb-4 eyebrow">{eyebrow}</p>
      <h2 className="text-[calc(34px*var(--display-scale))] leading-[1.1] font-semibold tracking-[-0.03em] text-balance text-fg sm:text-[calc(44px*var(--display-scale))] sm:leading-[1.06]">
        {title}
      </h2>
      {lead ? <p className="mt-5 text-[16px] leading-relaxed text-pretty text-muted">{lead}</p> : null}
    </div>
  )
}

function BentoCard({
  className,
  icon: Icon,
  title,
  body,
  chip,
  beam,
  horizontal,
  children,
}: {
  className?: string
  icon: LucideIcon
  title: string
  body: string
  chip?: string
  beam?: boolean
  horizontal?: boolean
  children: ReactNode
}) {
  return (
    <SpotlightCard
      className={cn(
        'relative flex flex-col gap-6 overflow-hidden p-6 sm:p-7',
        horizontal && 'lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-10',
        className,
      )}
    >
      {beam ? <BorderBeam size={140} duration={9} radius={12} /> : null}
      <div>
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-[9px] bg-accent-soft text-accent">
            <Icon className="size-4" strokeWidth={1.9} aria-hidden />
          </span>
          {chip ? (
            <span className="rounded-full border border-accent/30 bg-accent-soft px-2 py-px text-[11px] font-semibold tracking-wide text-accent uppercase">
              {chip}
            </span>
          ) : null}
        </div>
        <h3 className="mt-4 heading-md text-fg">{title}</h3>
        <p className="mt-1.5 max-w-[520px] text-muted">{body}</p>
      </div>
      <div className="mt-auto">{children}</div>
    </SpotlightCard>
  )
}

const MINI_CLASSES = ['A', 'B', 'C', 'D', 'E'] as const

function PassportMini({ rows, classNote }: { rows: [string, string][]; classNote: string }) {
  return (
    <div className="grid gap-4 rounded-[12px] border border-border bg-surface-2/50 p-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-label text-subtle">{k}</dt>
              <dd className="mt-0.5 truncate font-medium text-fg tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[11.5px] leading-snug text-subtle">{classNote}</p>
      </div>
      <ol className="flex flex-col gap-1" aria-hidden>
        {MINI_CLASSES.map((c, i) => (
          <li
            key={c}
            className={cn(
              'flex h-6 items-center pl-2 text-[12px] font-semibold [clip-path:polygon(0_0,calc(100%-8px)_0,100%_50%,calc(100%-8px)_100%,0_100%)]',
              i === 1 ? 'text-white' : 'text-fg',
            )}
            style={{
              width: `${64 + i * 14}px`,
              background:
                i === 1
                  ? 'linear-gradient(90deg, var(--accent-hi), var(--accent))'
                  : `color-mix(in oklab, var(--accent) ${[30, 0, 20, 13, 8][i] ?? 8}%, var(--surface))`,
            }}
          >
            {c}
          </li>
        ))}
      </ol>
    </div>
  )
}

function RbacMatrix({
  roles,
  perms,
  granted,
  denied,
}: {
  roles: string[]
  perms: string[]
  granted: string
  denied: string
}) {
  // owner: all · compliance: publish+review · supplier: submit · verifier: review
  const grid = [
    [true, true, true],
    [true, true, false],
    [false, false, true],
    [false, true, false],
  ]
  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-surface-2/60 text-label text-subtle">
            <th className="px-3 py-2 text-left font-medium" />
            {perms.map((p) => (
              <th key={p} className="px-2 py-2 text-center font-medium">
                {p}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {roles.map((r, i) => (
            <tr key={r} className="border-t border-border">
              <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap text-fg">
                {r}
              </th>
              {perms.map((p, j) => {
                const ok = grid[i]?.[j] ?? false
                return (
                  <td key={p} className="px-2 py-2 text-center">
                    {ok ? (
                      <span className="inline-grid size-5 place-items-center rounded-full bg-success-soft text-success">
                        <Check className="size-3" strokeWidth={2.75} aria-label={granted} />
                      </span>
                    ) : (
                      <span className="inline-grid size-5 place-items-center rounded-full text-subtle/60">
                        <X className="size-3" strokeWidth={2.25} aria-label={denied} />
                      </span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FooterLinks({ title, links, className }: { title: string; links: [string, string][]; className?: string }) {
  return (
    <div className={className}>
      <p className="text-label font-medium text-fg">{title}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <a href={href} className="text-caption text-muted transition-colors hover:text-fg">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
