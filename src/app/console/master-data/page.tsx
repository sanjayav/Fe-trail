import type { ReactNode } from 'react'
import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import {
  AlertTriangle,
  Award,
  Building2,
  CalendarClock,
  Factory,
  FileText,
  Layers,
  Lock,
  MapPin,
  Package,
  Sigma,
  type LucideIcon,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
  Tabs,
} from '@/components/ui'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import {
  CERTIFICATE_KINDS,
  MASTERDATA_AREAS,
  MATERIAL_CATEGORIES,
  SITE_FUNCTIONS,
  listAllMembers,
  listCertificates,
  listMaterials,
  listSites,
  listStewards,
  subjectOptions,
} from '@/server/services/masterdata'
import { countSupplierParties } from '@/server/services/suppliers'
import type { MasterdataArea } from '@/server/db/schema'
import { pick } from '@/lib/i18n-text'
import { countryFlag } from '@/app/console/suppliers/_components/flag'
import { saveCertificateAction } from './actions'
import {
  CertificateSheet,
  MaterialSheet,
  MintBpnsButton,
  RevokeStewardButton as RevokeSlot,
  SiteSheet,
} from './_components/sheets'
import { DelegateSheet } from './_components/delegate-sheet'

const TABS = ['sites', 'materials', 'certificates', 'stewards'] as const
type Tab = (typeof TABS)[number]
const AREA_ICON: Record<MasterdataArea, LucideIcon> = {
  sites: Factory,
  materials: Package,
  suppliers: Building2,
  certificates: Award,
  factors: Sigma,
}
const EXPIRY_WARNING_DAYS = 90

export default async function MasterDataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireTenant()
  const [sp, t, locale, format] = await Promise.all([
    searchParams,
    getTranslations('masterdata'),
    getLocale(),
    getFormatter(),
  ])
  const raw = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as Tab) : 'sites'
  const canArea = (a: MasterdataArea) => can(ctx, 'masterdata.edit', { type: 'masterdata', id: a })

  const [sites, materials, certificates, stewards, options, supplierCount] = await Promise.all([
    listSites(ctx.tenantId),
    listMaterials(ctx.tenantId),
    listCertificates(ctx.tenantId),
    listStewards(ctx.tenantId),
    subjectOptions(ctx.tenantId),
    countSupplierParties(ctx.tenantId),
  ])
  const ownPartyId = options.parties.find((p) => p.kind === 'producer')?.id ?? null
  const supplierOptions = options.parties
    .filter((p) => p.kind !== 'producer')
    .map(({ id, name, nameZh }) => ({ id, name, nameZh }))
  const now = Date.now()
  const expiring = certificates.filter(
    (c) => c.validUntil && c.validUntil.getTime() - now < EXPIRY_WARNING_DAYS * 86_400_000,
  ).length

  const canDelegate = (a: MasterdataArea) =>
    canArea(a) && (can(ctx, 'team.manage') || can(ctx, 'supplier.delegate', { type: 'masterdata', id: a }))
  const members = tab === 'stewards' && MASTERDATA_AREAS.some(canDelegate) ? await listAllMembers(ctx.tenantId) : []

  const items = TABS.map((k) => ({
    href: k === 'sites' ? '/console/master-data' : `/console/master-data?tab=${k}`,
    label: t(`tabs.${k}`),
    active: tab === k,
    count:
      k === 'sites'
        ? sites.length
        : k === 'materials'
          ? materials.length
          : k === 'certificates'
            ? certificates.length
            : undefined,
  }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />
      <Tabs items={items} label={t('title')} />

      {tab === 'sites' && (
        <Section
          canEdit={canArea('sites')}
          readOnly={t('readOnly', { area: t('areas.sites.title') })}
          action={<SiteSheet functions={SITE_FUNCTIONS} parties={supplierOptions} ownPartyId={ownPartyId} />}
        >
          {sites.length === 0 ? (
            <Card>
              <EmptyState
                icon={Factory}
                title={t('sites.emptyTitle')}
                description={t('sites.emptyBody')}
                action={
                  canArea('sites') ? (
                    <SiteSheet functions={SITE_FUNCTIONS} parties={supplierOptions} ownPartyId={ownPartyId} />
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <TableCard>
              <Table>
                <THead>
                  <TR>
                    <TH>{t('fields.name')}</TH>
                    <TH>{t('fields.function')}</TH>
                    <TH>{t('fields.bpns')}</TH>
                    <TH>{t('fields.city')}</TH>
                    <TH>{t('fields.cbamInstallationId')}</TH>
                    <TH>{t('fields.party')}</TH>
                    {canArea('sites') ? <TH className="w-12">{''}</TH> : null}
                  </TR>
                </THead>
                <TBody>
                  {sites.map(({ site, partyName, partyNameZh, partyKind }) => (
                    <TR key={site.id}>
                      <TD>
                        <span className="block font-medium text-fg">{pick(locale, site.name, site.nameZh)}</span>
                        {locale === 'zh-CN' ? (
                          site.nameZh ? (
                            <span className="block text-xs text-muted">{site.name}</span>
                          ) : null
                        ) : site.nameZh ? (
                          <span className="block text-xs text-muted" lang="zh-CN">
                            {site.nameZh}
                          </span>
                        ) : null}
                      </TD>
                      <TD>
                        <Badge>
                          {t.has(`functions.${site.function}`) ? t(`functions.${site.function}`) : site.function}
                        </Badge>
                      </TD>
                      <TD>
                        {site.bpns ? (
                          <Mono copy>{site.bpns}</Mono>
                        ) : canArea('sites') ? (
                          <MintBpnsButton siteId={site.id} />
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </TD>
                      <TD className="text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden>{countryFlag(site.country)}</span>
                          {site.city ?? '—'}
                        </span>
                      </TD>
                      <TD>
                        {site.cbamInstallationId ? (
                          <Mono>{site.cbamInstallationId}</Mono>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </TD>
                      <TD>
                        {site.partyId && partyName && partyKind !== 'producer' ? (
                          <Link href={`/console/suppliers/${site.partyId}`} className="text-fg hover:text-accent">
                            {pick(locale, partyName, partyNameZh)}
                          </Link>
                        ) : (
                          <span className="text-muted">{t('sites.ownSite')}</span>
                        )}
                      </TD>
                      {canArea('sites') ? (
                        <TD>
                          <SiteSheet
                            functions={SITE_FUNCTIONS}
                            parties={supplierOptions}
                            ownPartyId={ownPartyId}
                            site={{
                              id: site.id,
                              name: site.name,
                              nameZh: site.nameZh,
                              function: site.function,
                              city: site.city,
                              country: site.country,
                              cbamInstallationId: site.cbamInstallationId,
                              partyId: site.partyId,
                              bpns: site.bpns,
                            }}
                          />
                        </TD>
                      ) : null}
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableCard>
          )}
        </Section>
      )}

      {tab === 'materials' && (
        <Section
          canEdit={canArea('materials')}
          readOnly={t('readOnly', { area: t('areas.materials.title') })}
          action={<MaterialSheet categories={MATERIAL_CATEGORIES} suppliers={supplierOptions} />}
        >
          {materials.length === 0 ? (
            <Card>
              <EmptyState
                icon={Package}
                title={t('materials.emptyTitle')}
                description={t('materials.emptyBody')}
                action={
                  canArea('materials') ? (
                    <MaterialSheet categories={MATERIAL_CATEGORIES} suppliers={supplierOptions} />
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <TableCard>
              <Table>
                <THead>
                  <TR>
                    <TH>{t('fields.name')}</TH>
                    <TH>{t('fields.category')}</TH>
                    <TH>{t('fields.supplier')}</TH>
                    {canArea('materials') ? <TH className="w-12">{''}</TH> : null}
                  </TR>
                </THead>
                <TBody>
                  {materials.map(({ material, supplierName, supplierNameZh, supplierTier }) => (
                    <TR key={material.id}>
                      <TD>
                        <span className="block font-medium text-fg">
                          {pick(locale, material.name, material.nameZh)}
                        </span>
                        {locale === 'zh-CN' && material.nameZh ? (
                          <span className="block text-xs text-muted">{material.name}</span>
                        ) : null}
                        {locale !== 'zh-CN' && material.nameZh ? (
                          <span className="block text-xs text-muted" lang="zh-CN">
                            {material.nameZh}
                          </span>
                        ) : null}
                      </TD>
                      <TD>
                        <Badge icon={Layers}>
                          {t.has(`categories.${material.category}`)
                            ? t(`categories.${material.category}`)
                            : material.category}
                        </Badge>
                      </TD>
                      <TD>
                        {material.supplierPartyId && supplierName ? (
                          <span className="inline-flex items-center gap-2">
                            <Link
                              href={`/console/suppliers/${material.supplierPartyId}`}
                              className="text-fg hover:text-accent"
                            >
                              {pick(locale, supplierName, supplierNameZh)}
                            </Link>
                            {supplierTier ? <Badge>{t('tier', { n: supplierTier })}</Badge> : null}
                          </span>
                        ) : (
                          <span className="text-subtle">{t('materials.noSupplier')}</span>
                        )}
                      </TD>
                      {canArea('materials') ? (
                        <TD>
                          <MaterialSheet
                            categories={MATERIAL_CATEGORIES}
                            suppliers={supplierOptions}
                            material={{
                              id: material.id,
                              name: material.name,
                              nameZh: material.nameZh,
                              category: material.category,
                              supplierPartyId: material.supplierPartyId,
                            }}
                          />
                        </TD>
                      ) : null}
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableCard>
          )}
        </Section>
      )}

      {tab === 'certificates' && (
        <Section
          canEdit={canArea('certificates')}
          readOnly={t('readOnly', { area: t('areas.certificates.title') })}
          action={
            <CertificateSheet
              action={saveCertificateAction}
              kinds={CERTIFICATE_KINDS}
              subjects={{ sites: options.sites, products: options.products, parties: supplierOptions }}
            />
          }
          note={
            expiring > 0 ? (
              <Badge tone="warning" icon={AlertTriangle}>
                {t('certificates.expiringCount', { n: expiring })}
              </Badge>
            ) : undefined
          }
        >
          {certificates.length === 0 ? (
            <Card>
              <EmptyState icon={Award} title={t('certificates.emptyTitle')} description={t('certificates.emptyBody')} />
            </Card>
          ) : (
            <TableCard>
              <Table>
                <THead>
                  <TR>
                    <TH>{t('fields.kind')}</TH>
                    <TH>{t('fields.reference')}</TH>
                    <TH>{t('fields.issuer')}</TH>
                    <TH>{t('fields.subject')}</TH>
                    <TH>{t('fields.validity')}</TH>
                    <TH>{t('fields.file')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {certificates.map((c) => {
                    const days = c.validUntil ? Math.ceil((c.validUntil.getTime() - now) / 86_400_000) : null
                    return (
                      <TR key={c.id}>
                        <TD>
                          <span className="font-medium text-fg">
                            {t.has(`kinds.${c.kind}`) ? t(`kinds.${c.kind}`) : c.kind}
                          </span>
                        </TD>
                        <TD>
                          <Mono>{c.reference}</Mono>
                        </TD>
                        <TD className="text-muted">{c.issuer ?? '—'}</TD>
                        <TD>
                          <span className="flex flex-col">
                            <span className="text-fg">
                              {c.subjectType === 'tenant'
                                ? pick(locale, ctx.tenant.name, ctx.tenant.nameZh)
                                : c.subjectName
                                  ? pick(locale, c.subjectName, c.subjectNameZh)
                                  : '—'}
                            </span>
                            <span className="text-xs text-muted">{t(`subjects.${c.subjectType}`)}</span>
                          </span>
                        </TD>
                        <TD>
                          <span className="flex flex-col gap-1">
                            <span className="text-muted tabular-nums">
                              {c.validFrom ? format.dateTime(c.validFrom, { dateStyle: 'medium' }) : '…'} –{' '}
                              {c.validUntil
                                ? format.dateTime(c.validUntil, { dateStyle: 'medium' })
                                : t('certificates.noExpiry')}
                            </span>
                            {days !== null && days < 0 ? (
                              <Badge tone="danger" icon={CalendarClock} className="self-start">
                                {t('certificates.expired')}
                              </Badge>
                            ) : days !== null && days <= EXPIRY_WARNING_DAYS ? (
                              <Badge tone="warning" icon={CalendarClock} className="self-start">
                                {t('certificates.expiresIn', { n: days })}
                              </Badge>
                            ) : null}
                          </span>
                        </TD>
                        <TD>
                          {c.fileId ? (
                            <a
                              href={`/api/files/${c.fileId}`}
                              className="inline-flex max-w-48 items-center gap-1.5 text-accent hover:underline"
                              target="_blank"
                              rel="noreferrer"
                            >
                              <FileText className="size-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{c.fileName ?? t('certificates.view')}</span>
                            </a>
                          ) : (
                            <span className="text-subtle">—</span>
                          )}
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>
            </TableCard>
          )}
        </Section>
      )}

      {tab === 'stewards' && (
        <StewardsTab
          t={t}
          locale={locale}
          stewards={stewards}
          counts={{
            sites: sites.length,
            materials: materials.length,
            suppliers: supplierCount,
            certificates: certificates.length,
            factors: null,
          }}
          canDelegate={canDelegate}
          members={members}
          parties={supplierOptions}
        />
      )}
    </div>
  )
}

function Section({
  canEdit,
  readOnly,
  action,
  note,
  children,
}: {
  canEdit: boolean
  readOnly: string
  action: ReactNode
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {!canEdit ? (
            <span className="inline-flex items-center gap-2 text-sm text-muted">
              <Lock className="size-4" aria-hidden />
              {readOnly}
            </span>
          ) : null}
          {note}
        </div>
        {canEdit ? action : null}
      </div>
      {children}
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'masterdata'>>>

function StewardsTab({
  t,
  locale,
  stewards,
  counts,
  canDelegate,
  members,
  parties,
}: {
  t: T
  locale: string
  stewards: Awaited<ReturnType<typeof listStewards>>
  counts: Record<MasterdataArea, number | null>
  canDelegate: (a: MasterdataArea) => boolean
  members: Awaited<ReturnType<typeof listAllMembers>>
  parties: { id: string; name: string; nameZh: string | null }[]
}) {
  const orgWide = stewards.filter((s) => s.area === 'all')
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-muted">{t('stewards.intro')}</p>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MASTERDATA_AREAS.map((area) => {
          const Icon = AREA_ICON[area]
          const list = stewards.filter((s) => s.area === area)
          const label = t(`areas.${area}.title`)
          return (
            <li
              key={area}
              className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-muted">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-fg">{label}</p>
                    <p className="text-xs leading-snug text-muted">{t(`areas.${area}.body`)}</p>
                  </div>
                </div>
                <span className="text-lg font-medium text-fg tabular-nums">{counts[area] ?? '—'}</span>
              </div>

              <div className="flex flex-1 flex-col gap-2">
                <p className="text-xs font-medium text-subtle">{t('stewards.heading')}</p>
                {list.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted">
                    <MapPin className="size-3.5 text-subtle" aria-hidden />
                    {t('stewards.none')}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {list.map((s) => (
                      <li key={s.assignmentId} className="flex items-center gap-2.5">
                        <Avatar name={s.name} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-fg">{s.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {s.partyName ? pick(locale, s.partyName, s.partyNameZh) : s.email}
                          </span>
                        </span>
                        {s.partyId ? <Badge tone="info">{t('stewards.supplierBadge')}</Badge> : null}
                        {canDelegate(area) ? (
                          <RevokeSlot assignmentId={s.assignmentId} area={area} name={s.name} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
                {orgWide.length > 0 ? (
                  <p className="text-xs text-subtle">
                    {t('stewards.orgWide', { names: orgWide.map((s) => s.name).join(', ') })}
                  </p>
                ) : null}
              </div>

              {canDelegate(area) ? (
                <div className="border-t border-border pt-3">
                  <DelegateSheet
                    area={area}
                    areaLabel={label}
                    members={members.map((m) => ({
                      userId: m.userId,
                      name: m.name,
                      email: m.email,
                      kind: m.kind,
                      partyName: m.partyName ?? null,
                      partyNameZh: m.partyNameZh ?? null,
                    }))}
                    parties={parties}
                    excludeUserIds={list.map((s) => s.userId)}
                  />
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
