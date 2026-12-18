import { BadgeCheck, Landmark, ScrollText } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { BrandTile } from '@/components/brand/brand-tile'
import { FeMark } from '@/components/brand/fe-mark'
import { Wordmark } from '@/components/brand/wordmark'
import { LocaleSwitch } from '@/components/shell/locale-switch'
import { ThemeToggle } from '@/components/shell/theme-toggle'
import { LoginForm } from './login-form'
import { SteelTexture } from '@/components/brand/steel-texture'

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
  const next = typeof sp.next === 'string' ? sp.next : undefined
  const noAccess = sp.error === 'no_access'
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
      <div className="flex min-w-0 flex-col px-6 py-6 sm:px-10 lg:col-span-5 lg:px-12 xl:px-16">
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
            <h1 className="display-md text-fg">{t('heading')}</h1>
            <p className="mt-2 mb-8 text-muted">{t('subheading')}</p>
            <LoginForm showDemo={showDemo} next={next} notice={noAccess ? te('noAccess') : undefined} />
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

        <div className="relative w-full max-w-[480px]">
          <BrandTile variant="hero" />
        </div>

        <div className="relative max-w-[640px] py-16">
          <h2 id="login-hero" className="display-xl text-balance text-fg xl:text-[calc(64px*var(--display-scale))]">
            {t('heroLine1')}
            <br />
            <span className="text-muted italic">{t('heroLine2')}</span>
          </h2>
          <p className="mt-6 max-w-[520px] text-[15px] leading-relaxed text-muted">{t('heroLead')}</p>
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
