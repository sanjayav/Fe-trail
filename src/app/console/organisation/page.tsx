import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowUpRight, Fingerprint, Info, KeyRound } from 'lucide-react'
import { Badge, ButtonLink, Card, Mono, PageHeader, Progress } from '@/components/ui'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getOrgProfile, getPlanUsage } from '@/server/services/org'
import { issuerDid } from '@/server/trust/sign'
import { MintBpnlButton } from './mint-bpnl-button'
import { OrgProfileForm } from './org-profile-form'

const COUNTRY_CODES = [
  'CN',
  'HK',
  'MO',
  'SG',
  'JP',
  'KR',
  'VN',
  'TH',
  'MY',
  'IN',
  'DE',
  'NL',
  'BE',
  'FR',
  'IT',
  'ES',
  'PL',
  'SE',
  'AT',
  'CZ',
  'GB',
  'TR',
  'US',
]

const DAY = 86_400_000

function trialInfo(trialEndsAt: Date | null, createdAt: Date): { daysLeft: number; totalDays: number } | null {
  if (!trialEndsAt) return null
  const now = Date.now()
  const daysLeft = Math.max(0, Math.ceil((trialEndsAt.getTime() - now) / DAY))
  const totalDays = Math.max(daysLeft, Math.round((trialEndsAt.getTime() - createdAt.getTime()) / DAY), 1)
  return { daysLeft, totalDays }
}

export default async function OrganisationPage() {
  const ctx = await requireTenant()
  const [t, locale, org, usage] = await Promise.all([
    getTranslations('org'),
    getLocale(),
    getOrgProfile(ctx.tenantId),
    getPlanUsage(ctx.tenantId),
  ])
  if (!org) notFound()

  const canManage = can(ctx, 'org.manage', { type: 'org' })
  const regionNames = new Intl.DisplayNames([locale], { type: 'region' })
  const countries = COUNTRY_CODES.includes(org.country) ? COUNTRY_CODES : [org.country, ...COUNTRY_CODES]
  const countryOptions = countries.map((code) => ({ code, label: `${regionNames.of(code) ?? code} (${code})` }))

  const did = issuerDid()
  const trial = org.plan === 'trial' ? trialInfo(org.trialEndsAt, org.createdAt) : null
  const limits = org.limits
  const usageRows: { key: 'products' | 'passports' | 'suppliers'; used: number; max: number | null }[] = [
    { key: 'products', used: usage.products, max: limits?.products ?? null },
    { key: 'passports', used: usage.passports, max: limits?.passports ?? null },
    { key: 'suppliers', used: usage.suppliers, max: limits?.suppliers ?? null },
  ]

  return (
    <div>
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title={t('profile.title')} description={t('profile.description')}>
          <OrgProfileForm
            canManage={canManage}
            countries={countryOptions}
            values={{
              name: org.name,
              nameZh: org.nameZh ?? '',
              uscc: org.uscc ?? '',
              city: org.city ?? '',
              address: org.address ?? '',
              country: org.country,
              eori: org.eori ?? '',
              website: org.website ?? '',
            }}
          />
        </Card>

        <div className="flex flex-col gap-6">
          {/* BPNL — Catena-X legal-entity identifier */}
          <Card
            title={
              <span className="flex items-center gap-2">
                <KeyRound className="size-4 text-muted" aria-hidden />
                {t('bpn.title')}
              </span>
            }
            actions={
              org.bpnl ? (
                <Badge tone="success" dot>
                  {t('bpn.issued')}
                </Badge>
              ) : (
                <Badge tone="warning" dot>
                  {t('bpn.missing')}
                </Badge>
              )
            }
          >
            <div className="flex flex-col gap-4">
              {org.bpnl ? (
                <div className="rounded-md border border-border bg-surface-2 px-3 py-2.5">
                  <div className="mb-1 text-xs text-muted">{t('bpn.label')}</div>
                  <Mono copy>{org.bpnl}</Mono>
                </div>
              ) : canManage ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-muted">{t('bpn.mintHint')}</p>
                  <MintBpnlButton />
                </div>
              ) : (
                <p className="text-sm text-muted">{t('bpn.askOwner')}</p>
              )}
              <p className="flex gap-2 text-xs leading-relaxed text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{t('bpn.explain')}</span>
              </p>
            </div>
          </Card>

          {/* Issuer DID */}
          <Card
            title={
              <span className="flex items-center gap-2">
                <Fingerprint className="size-4 text-muted" aria-hidden />
                {t('did.title')}
              </span>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="overflow-x-auto rounded-md border border-border bg-surface-2 px-3 py-2.5">
                <Mono copy>{did}</Mono>
              </div>
              <p className="text-xs leading-relaxed text-muted">{t('did.explain')}</p>
            </div>
          </Card>

          {/* Plan & usage */}
          <Card
            title={t('plan.title')}
            actions={
              org.plan === 'trial' ? (
                <Badge tone="info">{t('plan.trial')}</Badge>
              ) : (
                <Badge tone="success" dot>
                  {t('plan.full')}
                </Badge>
              )
            }
          >
            <div className="flex flex-col gap-5">
              {trial && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-muted">{t('plan.trialRemaining')}</span>
                    <span className="text-2xl font-semibold tabular-nums">
                      {t('plan.daysLeft', { count: trial.daysLeft })}
                    </span>
                  </div>
                  <Progress
                    label={t('plan.trialRemaining')}
                    value={trial.daysLeft}
                    max={trial.totalDays}
                    tone={trial.daysLeft <= 3 ? 'danger' : trial.daysLeft <= 7 ? 'warning' : 'accent'}
                  />
                </div>
              )}
              <dl className="flex flex-col gap-3.5">
                {usageRows.map((row) => (
                  <div key={row.key} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between text-sm">
                      <dt>{t(`plan.limits.${row.key}`)}</dt>
                      <dd className="text-muted tabular-nums">
                        {row.max === null
                          ? t('plan.unlimitedUsage', { used: row.used })
                          : t('plan.usage', { used: row.used, max: row.max })}
                      </dd>
                    </div>
                    {row.max !== null && (
                      <Progress
                        label={t(`plan.limits.${row.key}`)}
                        value={Math.min(row.used, row.max)}
                        max={row.max}
                        tone={row.used >= row.max ? 'danger' : row.used / row.max >= 0.8 ? 'warning' : 'accent'}
                      />
                    )}
                  </div>
                ))}
              </dl>
              {org.plan === 'trial' && (
                <ButtonLink href="/console/upgrade" variant="secondary" size="sm" className="self-start">
                  {t('plan.upgrade')}
                  <ArrowUpRight className="size-4" aria-hidden />
                </ButtonLink>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
