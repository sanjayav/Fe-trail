import type { ReactNode } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import {
  Award,
  ClipboardList,
  Database,
  FileText,
  GitFork,
  Mail,
  MapPin,
  UserRound,
  Users,
  Workflow,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  StatusBadge,
  Stepper,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { ROLE_BY_KEY } from '@/domain/roles'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getSupplierDetail, listOnboardingOwners, TRIAL_MAX_TIER } from '@/server/services/suppliers'
import { listCertificates } from '@/server/services/masterdata'
import { pick } from '@/lib/i18n-text'
import { onboardSupplierAction } from '../actions'
import { countryFlag, countryName } from '../_components/flag'
import { PartyName, RoleBadges, StatusPipeline } from '../_components/network'
import { OnboardSheet } from '../_components/onboard-sheet'
import { OwnerCell, StatusControls } from '../_components/owner-controls'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function displayValue(v: unknown): string {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if ('v' in o) return String(o.v)
    if (typeof o.name === 'string') return o.name
  }
  return v == null ? '—' : String(v)
}

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  const [{ id }, t, locale, format] = await Promise.all([
    params,
    getTranslations('suppliers'),
    getLocale(),
    getFormatter(),
  ])
  if (!UUID_RE.test(id)) notFound()
  const detail = await getSupplierDetail(ctx.tenantId, id)
  if (!detail) notFound()
  const { party, parent, children, owner, team, steps, tasks, dataPoints, address, checklist } = detail

  const [certs, owners] = await Promise.all([
    listCertificates(ctx.tenantId, { type: 'party', id }),
    listOnboardingOwners(ctx.tenantId),
  ])
  const canInvite = can(ctx, 'supplier.invite')
  const canDelegate = can(ctx, 'supplier.delegate')
  const trial = ctx.tenant.plan === 'trial'
  const maxTier = trial ? TRIAL_MAX_TIER : null
  const name = pick(locale, party.name, party.nameZh)
  const firstOpen = checklist.findIndex((c) => !c.done)
  const ownerOptions = owners.map((o) => ({
    userId: o.userId,
    name: o.name,
    email: o.email,
    hint: o.steward ? `${t('owner.steward')}${o.hint ? ` · ${o.hint}` : ''}` : o.hint,
  }))
  const now = Date.now()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/console/suppliers', label: t('title') }}
        eyebrow={t('detail.eyebrow', { n: party.tier })}
        title={name}
        description={locale === 'zh-CN' ? (party.nameZh ? party.name : undefined) : (party.nameZh ?? undefined)}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <span aria-hidden>{countryFlag(party.country)}</span>
              {countryName(party.country, locale)}
            </span>
            <RoleBadges row={party} max={4} />
            <StatusPipeline status={party.status} />
          </span>
        }
        actions={
          canInvite ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusControls partyId={party.id} status={party.status} />
              {party.kind !== 'customer' && (maxTier === null || party.tier < maxTier) ? (
                <OnboardSheet
                  action={onboardSupplierAction}
                  parents={[{ id: party.id, name: party.name, nameZh: party.nameZh, tier: party.tier }]}
                  owners={ownerOptions}
                  defaultParentId={party.id}
                  maxTier={maxTier}
                  label={t('actions.addSub')}
                  variant="secondary"
                />
              ) : null}
            </div>
          ) : undefined
        }
      />

      <Card title={t('checklist.title')} description={t('checklist.body')}>
        <Stepper
          label={t('checklist.title')}
          steps={checklist.map((c, i) => ({
            label: t(`checklist.${c.key}`),
            state: c.done ? 'done' : i === firstOpen ? 'current' : 'todo',
          }))}
        />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card
            title={t('detail.subSuppliers')}
            description={t('detail.subSuppliersBody')}
            actions={children.length > 0 ? <Badge>{children.length}</Badge> : undefined}
          >
            {children.length === 0 ? (
              <EmptyState icon={GitFork} title={t('detail.noSubs')} description={t('detail.noSubsBody')} />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {children.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 py-2.5"
                    style={{ paddingLeft: `${(c.tier - party.tier - 1) * 1.25}rem` }}
                  >
                    <span aria-hidden>{countryFlag(c.country)}</span>
                    <div className="min-w-0 flex-1">
                      <PartyName row={c} locale={locale} />
                    </div>
                    <Badge tone="accent">{t('tier', { n: c.tier })}</Badge>
                    <StatusPipeline status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t('detail.steps')} description={t('detail.stepsBody')}>
            {steps.length === 0 ? (
              <EmptyState icon={Workflow} title={t('detail.noSteps')} description={t('detail.noStepsBody')} />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {steps.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg">{pick(locale, s.name, s.nameZh)}</p>
                      <Link
                        href={`/console/products/${s.productId}?tab=process`}
                        className="text-xs text-muted hover:text-accent"
                      >
                        {pick(locale, s.productName, s.productNameZh)}
                      </Link>
                    </div>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                      {t.has(`cadence.${s.cadence}`) ? t(`cadence.${s.cadence}`) : s.cadence}
                      <Badge>{t('detail.attrs', { n: s.attributeCount })}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t('detail.tasks')} padded={tasks.length === 0}>
            {tasks.length === 0 ? (
              <EmptyState icon={ClipboardList} title={t('detail.noTasks')} description={t('detail.noTasksBody')} />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>{t('detail.task')}</TH>
                    <TH>{t('cols.status')}</TH>
                    <TH numeric>{t('detail.attributes')}</TH>
                    <TH>{t('detail.due')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {tasks.map((task) => (
                    <TR key={task.id}>
                      <TD>
                        <Link href="/console/tasks" className="text-fg hover:text-accent">
                          {pick(locale, task.title, task.titleZh)}
                        </Link>
                        {task.batchRef ? <Mono className="block text-xs">{task.batchRef}</Mono> : null}
                      </TD>
                      <TD>
                        <StatusBadge status={task.status} />
                      </TD>
                      <TD numeric>{task.attributeKeys.length}</TD>
                      <TD>
                        {task.dueAt ? (
                          <span
                            className={
                              task.status === 'open' && task.dueAt.getTime() < now ? 'text-danger' : 'text-muted'
                            }
                          >
                            {format.dateTime(task.dueAt, { dateStyle: 'medium' })}
                          </span>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>

          <Card title={t('detail.data')} description={t('detail.dataBody')} padded={dataPoints.length === 0}>
            {dataPoints.length === 0 ? (
              <EmptyState icon={Database} title={t('detail.noData')} description={t('detail.noDataBody')} />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>{t('detail.attribute')}</TH>
                    <TH>{t('detail.value')}</TH>
                    <TH>{t('detail.verification')}</TH>
                    <TH>{t('detail.submitted')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {dataPoints.map((d) => {
                    const def = ATTRIBUTE_BY_KEY[d.attributeKey]
                    return (
                      <TR key={d.id}>
                        <TD>
                          <span className="block text-fg">
                            {def ? pick(locale, def.label, def.labelZh) : d.attributeKey}
                          </span>
                          <span className="font-mono text-[11px] text-subtle">{d.attributeKey}</span>
                        </TD>
                        <TD className="max-w-56">
                          <span className="block truncate tabular-nums">
                            {displayValue(d.value)}
                            {d.unit ? <span className="ml-1 text-muted">{d.unit}</span> : null}
                          </span>
                          {d.evidenceFileId ? (
                            <a
                              href={`/api/files/${d.evidenceFileId}`}
                              className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                              target="_blank"
                              rel="noreferrer"
                            >
                              <FileText className="size-3" aria-hidden />
                              {t('detail.evidence')}
                            </a>
                          ) : null}
                        </TD>
                        <TD>
                          <StatusBadge status={d.verification} />
                        </TD>
                        <TD className="text-muted">{format.dateTime(d.createdAt, { dateStyle: 'medium' })}</TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card title={t('detail.profile')}>
            <dl className="flex flex-col gap-3 text-sm">
              <Item label={party.country === 'CN' ? t('fields.uscc') : t('fields.registration')}>
                {party.uscc ? <Mono copy>{party.uscc}</Mono> : null}
              </Item>
              <Item label="BPNL">{party.bpnl ? <Mono copy>{party.bpnl}</Mono> : null}</Item>
              <Item label={t('fields.contactName')}>
                {party.contactName ? (
                  <span className="flex flex-col">
                    <span className="text-fg">{party.contactName}</span>
                    {party.contactEmail ? (
                      <a
                        href={`mailto:${party.contactEmail}`}
                        className="inline-flex items-center gap-1 text-xs text-muted hover:text-accent"
                      >
                        <Mail className="size-3" aria-hidden />
                        {party.contactEmail}
                      </a>
                    ) : null}
                  </span>
                ) : null}
              </Item>
              <Item label={t('fields.address')}>
                {address ? (
                  <span className="inline-flex items-start gap-1.5 text-fg">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                    {address}
                  </span>
                ) : null}
              </Item>
              <Item label={t('fields.parent')}>
                {parent ? (
                  <Link href={`/console/suppliers/${parent.id}`} className="text-fg hover:text-accent">
                    {pick(locale, parent.name, parent.nameZh)}
                  </Link>
                ) : (
                  <span className="text-muted">
                    {t('detail.directSupplier', { org: pick(locale, ctx.tenant.name, ctx.tenant.nameZh) })}
                  </span>
                )}
              </Item>
              <Item label={t('fields.owner')}>
                <OwnerCell
                  partyId={party.id}
                  partyLabel={name}
                  owner={owner ? { userId: owner.userId, name: owner.name } : null}
                  owners={ownerOptions}
                  canDelegate={canDelegate}
                />
              </Item>
              <Item label={t('detail.since')}>
                <span className="text-muted">{format.dateTime(party.createdAt, { dateStyle: 'medium' })}</span>
              </Item>
            </dl>
          </Card>

          <Card title={t('detail.users')} actions={<Badge>{team.users.length}</Badge>}>
            {team.users.length === 0 && team.pending.length === 0 ? (
              <EmptyState icon={Users} title={t('detail.noUsers')} />
            ) : (
              <ul className="flex flex-col gap-3">
                {team.users.map((u) => (
                  <li key={u.userId} className="flex items-center gap-2.5">
                    <Avatar name={u.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">{u.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {u.roles.map((r) => pick(locale, ROLE_BY_KEY[r]?.label, ROLE_BY_KEY[r]?.labelZh)).join(' · ') ||
                          u.email}
                      </span>
                    </span>
                  </li>
                ))}
                {team.pending.map((p) => (
                  <li key={p.id} className="flex items-center gap-2.5">
                    <span className="border-border-strong grid size-6 place-items-center rounded-full border border-dashed text-subtle">
                      <UserRound className="size-3" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-muted">{p.name ?? p.email}</span>
                      <span className="block truncate text-xs text-subtle">{p.email}</span>
                    </span>
                    <StatusBadge status="pending" />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t('detail.certificates')}>
            {certs.length === 0 ? (
              <EmptyState icon={Award} title={t('detail.noCerts')} />
            ) : (
              <ul className="flex flex-col gap-3">
                {certs.map((c) => {
                  const expired = c.validUntil ? c.validUntil.getTime() < now : false
                  return (
                    <li key={c.id} className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block text-sm text-fg">
                          {t.has(`certKinds.${c.kind}`) ? t(`certKinds.${c.kind}`) : c.kind}
                        </span>
                        <Mono className="text-xs">{c.reference}</Mono>
                      </span>
                      {c.validUntil ? (
                        <Badge tone={expired ? 'danger' : 'neutral'}>
                          {expired ? t('detail.expired') : format.dateTime(c.validUntil, { dateStyle: 'medium' })}
                        </Badge>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>{children ?? <span className="text-subtle">—</span>}</dd>
    </div>
  )
}
