import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowRight, Eye, FileCheck2, Network, ScanLine, ShieldCheck, Sparkles } from 'lucide-react'
import { Badge, ButtonLink, Card } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { can } from '@/server/auth/rbac'
import { isWorkspaceExpired, requireTenant } from '@/server/auth/session'
import { LoadAndGoButton } from '../workspace/_components/controls'

export async function generateMetadata() {
  const t = await getTranslations('sandbox.welcome')
  return { title: t('metaTitle') }
}

const TRY = [
  { key: 'map', icon: Network },
  { key: 'review', icon: ShieldCheck },
  { key: 'passport', icon: FileCheck2 },
  { key: 'scan', icon: ScanLine },
  { key: 'viewAs', icon: Eye },
] as const

export default async function WelcomePage() {
  const ctx = await requireTenant()
  const { tenant } = ctx
  if (tenant.kind !== 'sandbox' && tenant.kind !== 'pilot') redirect('/console')
  if (tenant.sampleDataLoadedAt || isWorkspaceExpired(tenant)) redirect('/console')
  const canLoad = can(ctx, 'org.manage', { type: 'org' }) && !ctx.actingAs
  if (!canLoad) redirect('/console')

  const [t, locale] = await Promise.all([getTranslations('sandbox.welcome'), getLocale()])
  const firstName = ctx.name.split(/\s+/)[0] ?? ctx.name

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 py-4">
      <header className="flex flex-col gap-3">
        <Badge tone="accent" icon={Sparkles} className="self-start">
          {t('eyebrow')}
        </Badge>
        <h1 className="display-sm text-fg">{t('title', { name: firstName })}</h1>
        <p className="max-w-2xl text-muted">{t('lede', { workspace: pick(locale, tenant.name, tenant.nameZh) })}</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-accent/40" title={t('sample.title')} description={t('sample.description')}>
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-1.5 text-caption text-muted">
              {(['mill', 'suppliers', 'passports', 'personas'] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                  {t(`sample.points.${k}`)}
                </li>
              ))}
            </ul>
            <LoadAndGoButton />
            <p className="text-label text-subtle">{t('sample.note')}</p>
          </div>
        </Card>

        <Card title={t('blank.title')} description={t('blank.description')}>
          <div className="flex h-full flex-col gap-4">
            <ul className="flex flex-col gap-1.5 text-caption text-muted">
              {(['products', 'suppliers', 'team'] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-strong" aria-hidden />
                  {t(`blank.points.${k}`)}
                </li>
              ))}
            </ul>
            <ButtonLink href="/console" variant="secondary" size="lg" className="w-full sm:w-auto">
              {t('blank.cta')}
              <ArrowRight aria-hidden />
            </ButtonLink>
            <p className="text-label text-subtle">{t('blank.note')}</p>
          </div>
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="heading-sm text-fg">{t('try.title')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TRY.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-3 rounded-card border border-border bg-surface p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-fg">{t(`try.${key}.title`)}</p>
                <p className="mt-0.5 text-caption text-muted">{t(`try.${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
