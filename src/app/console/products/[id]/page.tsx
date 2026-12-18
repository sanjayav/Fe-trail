import type { ReactNode } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import {
  ArrowRight,
  Building2,
  FileStack,
  FileText,
  GitBranch,
  Globe2,
  Paperclip,
  ScanLine,
  ShieldAlert,
  Users,
  Workflow,
} from 'lucide-react'
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  Progress,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
  Tabs,
} from '@/components/ui'
import {
  ATTRIBUTE_BY_KEY,
  DATA_SETS,
  GROUP_LABELS,
  performanceClass,
  type AccessTier,
  type AttrGroup,
} from '@/domain/datasets'
import { OPTIONAL_STEPS, ROUTE_LABELS, ROUTE_TEMPLATES } from '@/domain/process-templates'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import {
  getProduct,
  listFamilies,
  listInternalMembers,
  productAdminList,
  productCoverage,
  productPassports,
  productProcessSummary,
  productSuppliers,
} from '@/server/services/products'
import { pick } from '@/lib/i18n-text'
import { FormIcon } from '../_components/form-icon'
import { AdminsPanel } from './_components/admins-panel'
import { DataSetSwitcher } from './_components/data-set-switcher'
import { EditProductSheet } from './_components/edit-product-sheet'

const TABS = ['overview', 'dataset', 'admins', 'process', 'suppliers', 'passports'] as const
type Tab = (typeof TABS)[number]
const FLAT_FORMS = new Set(['hrc', 'crc', 'hdg', 'plate'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireTenant()
  const [{ id }, sp, t, locale, format, tCopilot] = await Promise.all([
    params,
    searchParams,
    getTranslations('products'),
    getLocale(),
    getFormatter(),
    getTranslations('copilot'),
  ])
  if (!UUID_RE.test(id)) notFound()
  const product = await getProduct(ctx.tenantId, id)
  if (!product) notFound()

  const tabParam = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'overview'
  const canManage = can(ctx, 'product.manage', { type: 'product', id })

  const [families, coverage, admins, process, suppliers, passports] = await Promise.all([
    listFamilies(ctx.tenantId),
    productCoverage(ctx.tenantId, id, product.defaultDataSet),
    productAdminList(ctx.tenantId, id),
    productProcessSummary(ctx.tenantId, id),
    productSuppliers(ctx.tenantId, id),
    productPassports(ctx.tenantId, id),
  ])
  const family = families.find((f) => f.id === product.familyId)
  const name = pick(locale, product.name, product.nameZh)
  const routeLabel = pick(locale, ROUTE_LABELS[product.route].en, ROUTE_LABELS[product.route].zh)
  const base = `/console/products/${id}`

  const tabs = TABS.map((k) => ({
    href: k === 'overview' ? base : `${base}?tab=${k}`,
    label: t(`detail.tabs.${k}`),
    active: tab === k,
    count:
      k === 'admins'
        ? admins.length
        : k === 'process'
          ? (process?.steps.length ?? 0)
          : k === 'suppliers'
            ? suppliers.length
            : k === 'passports'
              ? passports.length
              : undefined,
  }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/console/products', label: t('title') }}
        eyebrow={family ? pick(locale, family.name, family.nameZh) : t(`forms.${product.form}`)}
        title={name}
        description={[product.gradeEn, product.gradeGb].filter(Boolean).join(' / ')}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <Badge>{routeLabel}</Badge>
            <Badge tone="accent">{t('dataSet.badge', { v: product.defaultDataSet })}</Badge>
            {product.cnCode ? (
              <span className="text-xs text-muted">
                CN <Mono>{product.cnCode}</Mono>
              </span>
            ) : null}
            {product.status !== 'active' ? <StatusBadge status={product.status} /> : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManage ? (
              <EditProductSheet
                product={{
                  id: product.id,
                  name: product.name,
                  nameZh: product.nameZh,
                  gradeEn: product.gradeEn,
                  gradeGb: product.gradeGb,
                  standard: product.standard,
                  cnCode: product.cnCode,
                  gtin: product.gtin,
                  description: product.description,
                  descriptionZh: product.descriptionZh,
                  referencePcf: product.referencePcf,
                }}
              />
            ) : null}
            {can(ctx, 'compliance.view') ? (
              <ButtonLink href={`/console/cbam/copilot?productId=${product.id}`} variant="secondary">
                <ScanLine className="size-4" aria-hidden />
                {tCopilot('promo.productCta')}
              </ButtonLink>
            ) : null}
            <ButtonLink href={`${base}/process`} variant={canManage ? 'primary' : 'secondary'}>
              <Workflow className="size-4" aria-hidden />
              {t('detail.openProcess')}
            </ButtonLink>
          </div>
        }
      />

      <Tabs items={tabs} label={t('detail.tabsLabel')} />

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Card title={t('detail.spec')}>
              <div className="flex flex-col gap-6 sm:flex-row">
                <div className="flex size-28 shrink-0 items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface-2 text-accent">
                  <FormIcon form={product.form} className="size-20" title={t(`forms.${product.form}`)} />
                </div>
                <dl className="grid flex-1 grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <Row label={t('fields.name')} value={product.name} />
                  <Row label={t('fields.nameZh')} value={product.nameZh} />
                  <Row label={t('fields.gradeEn')} value={product.gradeEn} mono />
                  <Row label={t('fields.gradeGb')} value={product.gradeGb} mono />
                  <Row label={t('fields.standard')} value={product.standard} />
                  <Row label={t('fields.form')} value={t(`forms.${product.form}`)} />
                  <Row label={t('fields.route')} value={routeLabel} />
                  <Row
                    label={t('fields.referencePcf')}
                    value={
                      product.referencePcf != null
                        ? `${format.number(product.referencePcf, { maximumFractionDigits: 2, minimumFractionDigits: 2 })} t CO₂e/t`
                        : null
                    }
                    extra={
                      product.referencePcf != null && FLAT_FORMS.has(product.form) ? (
                        <Badge tone="info" title={t('detail.classHint')}>
                          {t('detail.class', { cls: performanceClass(product.referencePcf) })}
                        </Badge>
                      ) : null
                    }
                  />
                </dl>
              </div>
              {product.description || product.descriptionZh ? (
                <p className="mt-6 border-t border-border pt-4 text-sm leading-relaxed text-muted">
                  {pick(locale, product.description, product.descriptionZh)}
                </p>
              ) : null}
            </Card>

            <Card
              title={t('detail.coverageTitle')}
              description={t('detail.coverageBody', { v: product.defaultDataSet })}
              actions={
                <Link href={`${base}?tab=dataset`} className="text-sm text-accent hover:underline">
                  {t('detail.viewAttributes')}
                </Link>
              }
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <CoverageStat
                  label={t('coverage.product')}
                  hint={t('coverage.productHint')}
                  value={coverage.productLevel}
                  total={coverage.mandatory}
                  tone="success"
                />
                <CoverageStat
                  label={t('coverage.batch')}
                  hint={t('coverage.batchHint')}
                  value={coverage.batchLevel}
                  total={coverage.mandatory}
                  tone="info"
                />
                <CoverageStat
                  label={t('coverage.collect')}
                  hint={t('coverage.collectHint')}
                  value={coverage.toCollect}
                  total={coverage.mandatory}
                  tone="warning"
                />
              </div>
              {coverage.collectKeys.length > 0 ? (
                <div className="mt-5 border-t border-border pt-4">
                  <p className="mb-2 text-xs font-medium text-subtle">{t('coverage.collectList')}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {coverage.collectKeys.map((k) => {
                      const a = ATTRIBUTE_BY_KEY[k]
                      return (
                        <li key={k}>
                          <Badge tone="warning">{a ? pick(locale, a.label, a.labelZh) : k}</Badge>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card title={t('detail.identifiers')}>
              <dl className="flex flex-col gap-3 text-sm">
                <IdRow label={t('ids.productId')} value={product.id} />
                <IdRow label={t('fields.cnCode')} value={product.cnCode} />
                <IdRow label={t('fields.gtin')} value={product.gtin} />
                <IdRow label={t('ids.operatorUscc')} value={ctx.tenant.uscc} />
                <IdRow label={t('ids.operatorBpnl')} value={ctx.tenant.bpnl} />
              </dl>
            </Card>
            <Card title={t('detail.dataSetCard')}>
              <p className="font-mono text-2xl text-accent tabular-nums">{product.defaultDataSet}</p>
              <p className="mt-1 text-sm font-medium text-fg">
                {pick(locale, DATA_SETS[product.defaultDataSet].name, DATA_SETS[product.defaultDataSet].nameZh)}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {pick(locale, DATA_SETS[product.defaultDataSet].summary, DATA_SETS[product.defaultDataSet].summaryZh)}
              </p>
            </Card>
            <Card title={t('detail.tabs.admins')}>
              {admins.length === 0 ? (
                <p className="text-sm text-muted">{t('admins.emptyTitle')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {admins.map((a) => (
                    <li key={a.assignmentId} className="text-sm text-fg">
                      {a.name} <span className="text-xs text-muted">· {a.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === 'dataset' && (
        <div className="flex flex-col gap-6">
          <Card title={t('dataSet.title')} description={t('dataSet.body')}>
            <DataSetSwitcher productId={id} current={product.defaultDataSet} canManage={canManage} />
          </Card>
          <AttributeTable
            version={product.defaultDataSet}
            locale={locale}
            t={t}
            stepNames={new Map((process?.steps ?? []).map((s) => [s.key, pick(locale, s.name, s.nameZh)]))}
          />
        </div>
      )}

      {tab === 'admins' && (
        <Card>
          <AdminsPanel
            productId={id}
            canManage={canManage}
            admins={admins.map((a) => ({ ...a, createdAt: a.createdAt }))}
            members={
              canManage
                ? (await listInternalMembers(ctx.tenantId)).map((m) => ({
                    userId: m.userId,
                    name: m.name,
                    email: m.email,
                  }))
                : []
            }
          />
        </Card>
      )}

      {tab === 'process' &&
        (process && process.steps.length > 0 ? (
          <Card
            title={t('process.title')}
            description={t('process.summary', {
              n: process.steps.length,
              version: process.map.version,
              route: pick(
                locale,
                ROUTE_LABELS[process.map.routeTemplate].en,
                ROUTE_LABELS[process.map.routeTemplate].zh,
              ),
            })}
            actions={
              <ButtonLink href={`${base}/process`} size="sm">
                {t('process.open')}
                <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            }
          >
            <ol className="flex flex-col">
              {process.steps.map((s, i) => (
                <li key={s.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < process.steps.length - 1 ? (
                    <span aria-hidden className="absolute top-8 left-[15px] h-[calc(100%-2rem)] w-px bg-border" />
                  ) : null}
                  <span className="z-[1] grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface text-xs font-medium text-muted tabular-nums">
                    {s.position}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg">{pick(locale, s.name, s.nameZh)}</p>
                      <p className="text-xs text-muted">
                        {[
                          s.siteName ? pick(locale, s.siteName, s.siteNameZh) : null,
                          t.has(`cadence.${s.cadence}`) ? t(`cadence.${s.cadence}`) : s.cadence,
                          t('process.attrs', { n: s.attributeCount }),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {s.ownerName ? (
                      <Badge
                        tone={s.ownerType === 'party' ? 'info' : 'neutral'}
                        icon={s.ownerType === 'party' ? Building2 : Users}
                      >
                        {pick(locale, s.ownerName, s.ownerNameZh)}
                      </Badge>
                    ) : (
                      <Badge tone="warning">{t('process.unassigned')}</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={GitBranch}
              title={t('process.emptyTitle')}
              description={t('process.emptyBody')}
              action={
                <ButtonLink href={`${base}/process`}>
                  <Workflow className="size-4" aria-hidden />
                  {t('process.open')}
                </ButtonLink>
              }
            />
          </Card>
        ))}

      {tab === 'suppliers' &&
        (suppliers.length === 0 ? (
          <Card>
            <EmptyState
              icon={Building2}
              title={t('suppliersTab.emptyTitle')}
              description={t('suppliersTab.emptyBody')}
              action={
                <ButtonLink href={`${base}/process`} variant="secondary">
                  {t('process.open')}
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {suppliers.map(({ party, materials, steps }) => (
              <li key={party.id}>
                <Link
                  href={`/console/suppliers/${party.id}`}
                  className="hover:border-border-strong flex h-full flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-4 transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">{pick(locale, party.name, party.nameZh)}</p>
                      {party.uscc ? <Mono className="text-xs">{party.uscc}</Mono> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge>{t('suppliersTab.tier', { n: party.tier })}</Badge>
                      <StatusBadge status={party.status} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {steps.map((s, i) => (
                      <Badge key={`${s.name}-${i}`} tone="info" icon={Workflow}>
                        {pick(locale, s.name, s.nameZh)}
                      </Badge>
                    ))}
                  </div>
                  {materials.length > 0 ? (
                    <p className="text-xs text-muted">
                      <span className="text-subtle">{t('suppliersTab.materials')}: </span>
                      {materials.map((m) => pick(locale, m.name, m.nameZh)).join(locale === 'zh-CN' ? '、' : ', ')}
                    </p>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ))}

      {tab === 'passports' &&
        (passports.length === 0 ? (
          <Card>
            <EmptyState
              icon={FileStack}
              title={t('passportsTab.emptyTitle')}
              description={t('passportsTab.emptyBody')}
              action={
                <ButtonLink href="/console/passports/new" variant="secondary">
                  {t('passportsTab.create')}
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <TableCard>
            <Table>
              <THead>
                <TR>
                  <TH>{t('passportsTab.upi')}</TH>
                  <TH>{t('passportsTab.heat')}</TH>
                  <TH>{t('fields.dataSet')}</TH>
                  <TH>{t('passportsTab.state')}</TH>
                  <TH numeric>{t('passportsTab.version')}</TH>
                  <TH>{t('passportsTab.updated')}</TH>
                </TR>
              </THead>
              <TBody>
                {passports.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <Link
                        href={`/console/passports/${p.id}`}
                        className="font-mono text-[13px] text-fg hover:text-accent"
                      >
                        {p.upi}
                      </Link>
                    </TD>
                    <TD>{p.heatCode ? <Mono>{p.heatCode}</Mono> : <span className="text-subtle">—</span>}</TD>
                    <TD>
                      <Badge tone="accent">{t('dataSet.badge', { v: p.dataSetVersion })}</Badge>
                    </TD>
                    <TD>
                      <StatusBadge status={p.state} />
                    </TD>
                    <TD numeric>{p.currentVersion > 0 ? `v${p.currentVersion}` : '—'}</TD>
                    <TD className="text-muted">
                      {format.dateTime(p.publishedAt ?? p.updatedAt, { dateStyle: 'medium' })}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableCard>
        ))}
    </div>
  )
}

function Row({
  label,
  value,
  mono,
  extra,
}: {
  label: string
  value: string | null | undefined
  mono?: boolean
  extra?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex flex-wrap items-center gap-2 text-fg">
        {value ? (
          <span className={mono ? 'font-mono' : undefined}>{value}</span>
        ) : (
          <span className="text-subtle">—</span>
        )}
        {extra}
      </dd>
    </div>
  )
}

function IdRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>{value ? <Mono copy>{value}</Mono> : <span className="text-subtle">—</span>}</dd>
    </div>
  )
}

function CoverageStat({
  label,
  hint,
  value,
  total,
  tone,
}: {
  label: string
  hint: string
  value: number
  total: number
  tone: 'success' | 'info' | 'warning'
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-2xl font-medium text-fg tabular-nums">
        {value}
        <span className="text-sm font-normal text-subtle">/{total}</span>
      </p>
      <Progress value={value} max={Math.max(total, 1)} tone={tone} label={label} />
      <p className="text-xs leading-snug text-subtle">{hint}</p>
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'products'>>>

const TIER_STYLE: Record<AccessTier, { tone: 'neutral' | 'info' | 'warning'; icon: typeof Globe2 }> = {
  public: { tone: 'neutral', icon: Globe2 },
  legitimate: { tone: 'info', icon: Users },
  authority: { tone: 'warning', icon: ShieldAlert },
}

function AttributeTable({
  version,
  locale,
  t,
  stepNames,
}: {
  version: keyof typeof DATA_SETS
  locale: string
  t: T
  stepNames: Map<string, string>
}) {
  const attrs = DATA_SETS[version].attributes
  const groups = (Object.keys(GROUP_LABELS) as AttrGroup[]).filter((g) => attrs.some((a) => a.group === g))
  const templateName = (key: string) => {
    const s = [...Object.values(ROUTE_TEMPLATES).flat(), ...OPTIONAL_STEPS].find((x) => x.key === key)
    return s ? pick(locale, s.name, s.nameZh) : key
  }
  return (
    <TableCard title={t('dataSet.attributesTitle', { v: version })} description={t('dataSet.attributesBody')}>
      <Table>
        <THead>
          <TR>
            <TH>{t('dataSet.col.attribute')}</TH>
            <TH>{t('dataSet.col.tier')}</TH>
            <TH>{t('dataSet.col.necessity')}</TH>
            <TH>{t('dataSet.col.unit')}</TH>
            <TH>{t('dataSet.col.step')}</TH>
          </TR>
        </THead>
        {groups.map((g) => (
          <TBody key={g}>
            <TR>
              <TH scope="colgroup" colSpan={5} className="bg-surface-2 text-xs font-medium text-muted">
                {pick(locale, GROUP_LABELS[g].en, GROUP_LABELS[g].zh)}
                <span className="ml-2 font-normal text-subtle tabular-nums">
                  {attrs.filter((a) => a.group === g).length}
                </span>
              </TH>
            </TR>
            {attrs
              .filter((a) => a.group === g)
              .map((a) => {
                const tier = TIER_STYLE[a.tier]
                return (
                  <TR key={a.key}>
                    <TD>
                      <span className="flex items-center gap-1.5 text-fg">
                        {pick(locale, a.label, a.labelZh)}
                        {a.evidence ? (
                          <Paperclip className="size-3.5 text-subtle" aria-label={t('dataSet.evidence')} />
                        ) : null}
                        {a.since === version && version !== '1.0' ? (
                          <Badge tone="accent">{t('dataSet.new')}</Badge>
                        ) : null}
                      </span>
                      <span className="font-mono text-[11px] text-subtle">{a.key}</span>
                    </TD>
                    <TD>
                      <Badge tone={tier.tone} icon={tier.icon}>
                        {t(`tiers.${a.tier}`)}
                      </Badge>
                    </TD>
                    <TD>
                      <span className={a.necessity === 'mandatory' ? 'text-fg' : 'text-muted'}>
                        {t(`necessity.${a.necessity}`)}
                      </span>
                    </TD>
                    <TD className="text-muted">{a.unit ?? '—'}</TD>
                    <TD className="text-muted">
                      {a.defaultStep ? (
                        <span className="inline-flex items-center gap-1">
                          <Workflow className="size-3.5 text-subtle" aria-hidden />
                          {stepNames.get(a.defaultStep) ?? templateName(a.defaultStep)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="size-3.5 text-subtle" aria-hidden />
                          {t('dataSet.productLevel')}
                        </span>
                      )}
                    </TD>
                  </TR>
                )
              })}
          </TBody>
        ))}
      </Table>
    </TableCard>
  )
}
