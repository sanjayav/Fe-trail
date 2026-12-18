import { BadgeCheck, Landmark, QrCode, ScrollText, ShieldCheck } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { BrandTile } from '@/components/brand/brand-tile'
import { FeMark } from '@/components/brand/fe-mark'
import { Wordmark } from '@/components/brand/wordmark'
import { LocaleSwitch } from '@/components/shell/locale-switch'
import { ThemeToggle } from '@/components/shell/theme-toggle'
import { SteelTexture } from '@/components/brand/steel-texture'
import { Glow, GridBackground } from '@/components/motion/backgrounds'
import { safeNext } from '@/lib/security/safe-next'
import { LoginForm } from './login-form'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.login')
  return { title: t('metaTitle') }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const next = safeNext(typeof sp.next === 'string' ? sp.next : null) ?? undefined
  const noAccess = sp.error === 'no_access'
  const expired = sp.reason === 'expired'
  const t = await getTranslations('auth.login')
  const te = await getTranslations('auth.errors')
  const tc = await getTranslations('common.app')
  const showDemo = process.env.FE_TRAIL_SHOW_DEMO === '1'

  const proofs = [
    { icon: ScrollText, title: t('proof.espr'), hint: t('proof.esprHint') },
    { icon: Landmark, title: t('proof.cbam'), hint: t('proof.cbamHint') },
    { icon: BadgeCheck, title: t('proof.en10204'), hint: t('proof.en10204Hint') },
  ]

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-canvas lg:grid-cols-12">
      {/* ── Mobile / tablet brand band (≤1024px: collapses to 160px) ───── */}
      <section
        data-theme="dark"
        className="relative flex h-40 items-center overflow-hidden bg-canvas px-6 text-fg sm:px-10 lg:hidden"
        style={{ '--tile-bg': 'var(--canvas)' } as CSSProperties}
      >
        <SteelTexture />
        <div className="relative w-full max-w-[260px]">
          <BrandTile variant="compact" href="/" />
        </div>
      </section>

      {/* ── Form column (5/12) ──────────────────────────────────────────── */}
      <div className="relative isolate flex min-w-0 flex-col overflow-hidden px-6 py-6 sm:px-10 lg:col-span-5 lg:px-12 xl:px-16">
        <Glow tone="accent" className="-top-72 -left-80 -z-10 opacity-60" />
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="hidden items-center gap-2.5 rounded-control text-fg lg:flex" aria-label="Fe Trail">
            <FeMark size={28} />
            <Wordmark className="text-[20px]" />
          </Link>
          <span className="lg:hidden" />
          <div className="flex items-center gap-1.5">
            <LocaleSwitch />
            <ThemeToggle />
          </div>
        </div>

        <main className="flex flex-1 items-center py-10 lg:py-14">
          <div className="mx-auto w-full max-w-[400px]">
            <p className="mb-3 eyebrow">{t('eyebrow')}</p>
            <h1 className="page-title text-fg">{t('heading')}</h1>
            <p className="mt-2 mb-8 text-muted">{t('subheading')}</p>
            <LoginForm
              showDemo={showDemo}
              next={next}
              notice={noAccess ? te('noAccess') : expired ? te('sessionExpired') : undefined}
            />
          </div>
        </main>

        <footer className="text-center text-label text-subtle lg:text-left">{tc('legal')}</footer>
      </div>

      {/* ── Obsidian brand panel (7/12) ─────────────────────────────────── */}
      <section
        data-theme="dark"
        aria-labelledby="login-hero"
        className="relative hidden overflow-hidden bg-canvas text-fg lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-20"
        style={{ '--tile-bg': 'var(--canvas)' } as CSSProperties}
      >
        <SteelTexture />
        <GridBackground size={48} fade="radial" className="opacity-50" />
        <Glow tone="mixed" className="top-1/3 -right-72" />

        <div className="relative w-full max-w-[480px]">
          <BrandTile variant="hero" />
        </div>

        <div className="relative flex items-end justify-between gap-10 py-14">
          <div className="max-w-[560px]">
            <h2
              id="login-hero"
              className="text-[calc(52px*var(--display-scale))] leading-[1.04] font-semibold tracking-[-0.035em] text-balance text-fg"
            >
              {t('heroLine1')}
              <br />
              <span className="text-muted">{t('heroLine2')}</span>
            </h2>
            <p className="mt-6 max-w-[480px] text-[15px] leading-relaxed text-muted">{t('heroLead')}</p>
          </div>
          {/* Verified-passport glass card */}
          <div
            className="hidden w-[232px] shrink-0 rotate-[-2deg] rounded-[16px] p-4 shadow-xl glass xl:block"
            aria-hidden
          >
            <div className="flex items-center justify-between">
              <span className="eyebrow">{t('card.title')}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-1.5 py-px text-[10.5px] font-medium text-success">
                <ShieldCheck className="size-3" />
                {t('card.verified')}
              </span>
            </div>
            <p className="mt-3 font-mono text-[12px] text-fg">FT-AEI-H263K1187-05523</p>
            <div className="mt-3 flex items-end justify-between gap-3">
              <dl className="flex flex-col gap-1.5 text-[11px]">
                <div>
                  <dt className="text-subtle">{t('card.pcf')}</dt>
                  <dd className="font-medium text-fg tabular-nums">1.42 tCO₂e/t</dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('card.grade')}</dt>
                  <dd className="font-medium text-fg">S355JR</dd>
                </div>
              </dl>
              <span className="grid size-14 place-items-center rounded-[10px] border border-border bg-surface-2">
                <QrCode className="size-8 text-fg" strokeWidth={1.25} />
              </span>
            </div>
          </div>
        </div>

        <ul className="relative grid grid-cols-3 gap-px overflow-hidden rounded-card border border-border bg-border">
          {proofs.map(({ icon: Icon, title, hint }) => (
            <li key={title} className="flex flex-col gap-2 bg-canvas/95 p-5 backdrop-blur">
              <Icon className="size-[18px] text-accent" strokeWidth={1.75} aria-hidden />
              <p className="text-[13px] leading-5 font-medium text-fg">{title}</p>
              <p className="text-label text-subtle">{hint}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
