import { eq } from 'drizzle-orm'
import { CircleAlert, Clock, MailCheck } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { FeMark } from '@/components/brand/fe-mark'
import { Wordmark } from '@/components/brand/wordmark'
import { LocaleSwitch } from '@/components/shell/locale-switch'
import { ThemeToggle } from '@/components/shell/theme-toggle'
import { ButtonLink } from '@/components/ui/button'
import { ROLE_BY_KEY } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { db } from '@/server/db/client'
import { invitations, parties, products, tenants, users } from '@/server/db/schema'
import { sha256Hex } from '@/server/trust/sign'
import { InviteForm } from './invite-form'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.invite')
  return { title: t('metaTitle'), robots: { index: false, follow: false } }
}

async function loadInvitation(token: string) {
  if (!token || token.length > 256) return null
  const [row] = await db
    .select({
      email: invitations.email,
      name: invitations.name,
      role: invitations.role,
      scopeType: invitations.scopeType,
      scopeId: invitations.scopeId,
      kind: invitations.kind,
      expiresAt: invitations.expiresAt,
      acceptedAt: invitations.acceptedAt,
      tenantId: invitations.tenantId,
      orgName: tenants.name,
      orgNameZh: tenants.nameZh,
      partyName: parties.name,
      partyNameZh: parties.nameZh,
      inviterName: users.name,
    })
    .from(invitations)
    .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
    .leftJoin(parties, eq(parties.id, invitations.partyId))
    .leftJoin(users, eq(users.id, invitations.invitedBy))
    .where(eq(invitations.tokenHash, sha256Hex(token)))
    .limit(1)
  if (!row) return null

  let productName: { en: string; zh: string | null } | null = null
  if (row.scopeType === 'product' && row.scopeId && /^[0-9a-f-]{36}$/i.test(row.scopeId)) {
    const [p] = await db
      .select({ name: products.name, nameZh: products.nameZh, tenantId: products.tenantId })
      .from(products)
      .where(eq(products.id, row.scopeId))
      .limit(1)
    if (p && p.tenantId === row.tenantId) productName = { en: p.name, zh: p.nameZh }
  }
  return { ...row, productName }
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const [t, locale, format] = await Promise.all([getTranslations('auth.invite'), getLocale(), getFormatter()])
  const inv = await loadInvitation(decodeURIComponent(token))

  let content: ReactNode
  if (!inv) {
    content = <Notice icon={CircleAlert} title={t('invalidTitle')} body={t('invalidBody')} cta={t('goToSignIn')} />
  } else {
    const org = pick(locale, inv.orgName, inv.orgNameZh)
    const def = ROLE_BY_KEY[inv.role]
    const roleBase = def ? pick(locale, def.label, def.labelZh) : inv.role
    const role = inv.productName ? `${roleBase} · ${pick(locale, inv.productName.en, inv.productName.zh)}` : roleBase
    const party = inv.partyName ? pick(locale, inv.partyName, inv.partyNameZh) : null
    const bold = (chunks: ReactNode) => <strong className="font-medium text-fg">{chunks}</strong>

    if (inv.acceptedAt) {
      content = <Notice icon={MailCheck} title={t('acceptedTitle')} body={t('acceptedBody')} cta={t('goToSignIn')} />
    } else if (new Date(inv.expiresAt).getTime() < Date.now()) {
      content = <Notice icon={Clock} title={t('expiredTitle')} body={t('expiredBody', { org })} cta={t('goToSignIn')} />
    } else {
      const summary = (
        <span className="leading-relaxed text-muted">
          {t.rich('joinAs', { org, role, b: bold })}
          {party ? <> {t.rich('onBehalfOf', { party, b: bold })}</> : null}
        </span>
      )
      content = (
        <>
          <div className="mb-8">
            <p className="mb-3 eyebrow">{t('eyebrow')}</p>
            <h1 className="display-md text-fg">{t('heading')}</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">{summary}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-subtle">
              {inv.inviterName ? <span>{t('invitedBy', { name: inv.inviterName })}</span> : null}
              <span>{t('expires', { date: format.dateTime(new Date(inv.expiresAt), { dateStyle: 'medium' }) })}</span>
            </div>
          </div>
          <InviteForm
            token={decodeURIComponent(token)}
            email={inv.email}
            defaultName={inv.name ?? ''}
            summary={summary}
          />
          <p className="mt-6 text-center text-label text-subtle">{t('decline')}</p>
        </>
      )
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex items-center justify-between gap-4 px-6 py-5 sm:px-10">
        <Link href="/" className="flex items-center gap-2.5 rounded-control text-fg" aria-label="Fe Trail">
          <FeMark size={28} />
          <Wordmark className="text-[20px]" />
        </Link>
        <div className="flex items-center gap-1.5">
          <LocaleSwitch />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[460px] card-surface p-7 shadow-md sm:p-9">{content}</div>
      </main>
    </div>
  )
}

function Notice({
  icon: Icon,
  title,
  body,
  cta,
}: {
  icon: typeof CircleAlert
  title: string
  body: string
  cta: string
}) {
  return (
    <div className="flex flex-col items-start">
      <span className="mb-5 grid size-11 place-items-center rounded-full border border-border bg-surface-2 text-muted">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <h1 className="display-sm text-fg">{title}</h1>
      <p className="mt-2 text-muted">{body}</p>
      <ButtonLink href="/login" variant="secondary" className="mt-6">
        {cta}
      </ButtonLink>
    </div>
  )
}
