import type { ReactNode } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Download, ExternalLink, FileClock, FileJson, History, ShieldCheck } from 'lucide-react'
import {
  Badge,
  buttonClasses,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  Tabs,
} from '@/components/ui'
import { ATTRIBUTE_BY_KEY, DATA_SETS, GROUP_LABELS, type AttrGroup } from '@/domain/datasets'
import { asPassportBody, type PassportAttribute } from '@/domain/passport-body'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { computeCompleteness, resolvePassportData } from '@/server/services/passport-issue'
import {
  STATE_ACTIONS,
  diffBodies,
  getPassport,
  listEvents,
  listVersions,
  publicPassportUrl,
  scanStats,
} from '@/server/services/passports'
import { CompletenessPreview } from '../_components/completeness-preview'
import { PassportActions } from '../_components/passport-actions'
import { toPreviewResult } from '../_lib/preview'
import type { TransitionAction } from '../actions'
import { APP_TIME_ZONE } from '@/lib/datetime'

type Params = Promise<{ id: string }>
type Search = Promise<Record<string, string | string[] | undefined>>
const TABS = ['data', 'completeness', 'versions', 'activity', 'qr'] as const
type Tab = (typeof TABS)[number]

const PERM: Record<TransitionAction, 'passport.create' | 'passport.approve' | 'passport.publish'> = {
  submit: 'passport.create',
  return: 'passport.approve',
  approve: 'passport.approve',
  publish: 'passport.publish',
  revise: 'passport.publish',
  suspend: 'passport.publish',
  reinstate: 'passport.publish',
  revoke: 'passport.publish',
}

export default async function PassportWorkspace({ params, searchParams }: { params: Params; searchParams: Search }) {
  const ctx = await requireTenant()
  const [{ id }, sp] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const row = await getPassport(ctx.tenantId, id)
  if (!row) notFound()
  const { p, product } = row

  const [t, tc, locale] = await Promise.all([getTranslations('passports'), getTranslations('common'), getLocale()])
  const tab: Tab = (TABS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as Tab) : 'data'

  const [versions, events, scans, live] = await Promise.all([
    listVersions(ctx.tenantId, p.id),
    listEvents(ctx.tenantId, p.id),
    scanStats(ctx.tenantId, p.id),
    resolvePassportData({
      tenantId: ctx.tenantId,
      productId: p.productId,
      dataSetVersion: p.dataSetVersion,
      traceUnitId: p.traceUnitId,
      passportId: p.id,
      upi: p.upi,
    }),
  ])
  const latest = versions[0] ?? null
  const latestBody = latest ? asPassportBody(latest.body) : null
  const pinned = p.currentVersion > 0 && !!latestBody
  const attributes: Record<string, PassportAttribute> = pinned && latestBody ? latestBody.attributes : live.attributes
  const completeness = computeCompleteness(p.dataSetVersion, live.attributes)

  const scope = { type: 'product' as const, id: p.productId }
  const allowed = STATE_ACTIONS[p.state].filter((a) => can(ctx, PERM[a], scope))
  const blocked: Partial<Record<TransitionAction, string>> = {}
  if (allowed.includes('approve') && completeness.missingMandatory.length > 0) {
    blocked.approve = t('detail.approveBlocked', { count: completeness.missingMandatory.length })
  }

  const fmtDate = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat(locale, {
          timeZone: APP_TIME_ZONE,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(d)
      : '—'
  const publicPath = `/p/${encodeURIComponent(p.upi)}`
  const publicUrl = publicPassportUrl(p.upi)
  const isPublic = p.currentVersion > 0 && p.state !== 'draft'
  const href = (tb: Tab) => `/console/passports/${p.id}${tb === 'data' ? '' : `?tab=${tb}`}`

  return (
    <div>
      <PageHeader
        eyebrow={t('detail.eyebrow')}
        title={pick(locale, product.name, product.nameZh)}
        back={{ href: '/console/passports', label: t('title') }}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Mono copy>{p.upi}</Mono>
            <StatusBadge status={p.state} />
            <Badge tone="neutral">{tc('dataSets.label', { version: p.dataSetVersion })}</Badge>
            {p.currentVersion > 0 ? <Badge tone="neutral">v{p.currentVersion}</Badge> : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isPublic ? (
              <a href={publicPath} target="_blank" rel="noopener" className={buttonClasses({ variant: 'ghost' })}>
                <ExternalLink aria-hidden className="size-4" />
                {t('detail.previewPublic')}
              </a>
            ) : null}
            <PassportActions passportId={p.id} allowed={allowed} blocked={blocked} />
          </div>
        }
      />

      <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 rounded-card border border-border bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Meta label={tc('labels.grade')}>
          {product.gradeEn}
          {product.gradeGb ? ` / ${product.gradeGb}` : ''}
        </Meta>
        <Meta label={tc('labels.heatNumber')}>
          <Mono>{p.heatCode ?? '—'}</Mono>
        </Meta>
        <Meta label={tc('labels.coilNumber')}>
          <Mono>{p.batchCode ?? '—'}</Mono>
        </Meta>
        <Meta label={t('columns.completeness')}>
          <span className="tabular-nums">{completeness.percent}%</span>
        </Meta>
        <Meta label={t('columns.published')}>
          <span className="tabular-nums">{fmtDate(p.publishedAt)}</span>
        </Meta>
        <Meta label={t('columns.scans')}>
          <span className="tabular-nums">
            {scans.total} <span className="text-subtle">· {t('detail.scans30', { count: scans.last30 })}</span>
          </span>
        </Meta>
      </dl>

      <Tabs
        label={t('detail.eyebrow')}
        items={TABS.map((tb) => ({
          href: href(tb),
          label: t(`detail.tabs.${tb}`),
          active: tab === tb,
          ...(tb === 'versions' ? { count: versions.length } : {}),
          ...(tb === 'activity' ? { count: events.length } : {}),
        }))}
      />

      {tab === 'data' ? (
        <div className="grid gap-4">
          <p className="text-caption text-muted">
            {pinned ? t('detail.data.pinned', { version: p.currentVersion }) : t('detail.data.live')}
          </p>
          {(Object.keys(GROUP_LABELS) as AttrGroup[])
            .map((g) => ({ g, defs: DATA_SETS[p.dataSetVersion].attributes.filter((d) => d.group === g) }))
            .filter((x) => x.defs.length > 0)
            .map(({ g, defs }) => (
              <Card key={g} title={tc(`groups.${g}`)} padded={false}>
                <Table>
                  <THead>
                    <TR>
                      <TH className="w-[34%]">{t('detail.data.attribute')}</TH>
                      <TH>{t('detail.data.value')}</TH>
                      <TH>{tc('labels.source')}</TH>
                      <TH>{tc('labels.verification')}</TH>
                      <TH>{tc('labels.tier')}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {defs.map((d) => {
                      const a = attributes[d.key]
                      const submittedBy = live.resolved[d.key]?.submittedBy ?? null
                      return (
                        <TR key={d.key}>
                          <TD>
                            <div className="text-fg">{locale === 'zh-CN' ? d.labelZh : d.label}</div>
                            <div className="text-label text-subtle">{tc(`necessity.${d.necessity}`)}</div>
                          </TD>
                          <TD className="tabular-nums">
                            {a ? (
                              valueText(a, d.key, locale, tc)
                            ) : (
                              <span className="text-subtle">{t('detail.data.missing')}</span>
                            )}
                          </TD>
                          <TD className="text-muted">
                            {a
                              ? a.source === 'master_data'
                                ? t('detail.data.masterData')
                                : tc(`sources.${a.source}`)
                              : '—'}
                            {a && !pinned && submittedBy ? (
                              <div className="text-label text-subtle">{submittedBy}</div>
                            ) : null}
                          </TD>
                          <TD>
                            {a ? <StatusBadge status={a.verification} /> : <span className="text-subtle">—</span>}
                          </TD>
                          <TD className="text-muted">{tc(`tiers.${d.tier}`)}</TD>
                        </TR>
                      )
                    })}
                  </TBody>
                </Table>
              </Card>
            ))}
        </div>
      ) : null}

      {tab === 'completeness' ? (
        <CompletenessPreview
          preview={toPreviewResult(p.dataSetVersion, live.attributes, completeness)}
          productId={p.productId}
          passportId={p.id}
        />
      ) : null}

      {tab === 'versions' ? (
        versions.length === 0 ? (
          <Card>
            <EmptyState
              icon={History}
              title={t('detail.versions.empty')}
              description={t('detail.versions.emptyHint')}
            />
          </Card>
        ) : (
          <div className="grid gap-3">
            {versions.map((v, i) => {
              const body = asPassportBody(v.body)
              const prev = versions[i + 1]
              const diff = prev ? diffBodies(asPassportBody(prev.body), body) : null
              const changedKeys = diff ? [...diff.changed, ...diff.added, ...diff.removed] : []
              return (
                <Card key={v.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-caption font-medium tabular-nums">
                        v{v.version}
                      </span>
                      <div>
                        <div className="heading-sm text-fg">{v.changeReason ?? t('detail.versions.initial')}</div>
                        <div className="text-label text-subtle tabular-nums">{fmtDate(v.createdAt)}</div>
                      </div>
                    </div>
                    {i === 0 ? <Badge tone="success">{t('detail.versions.current')}</Badge> : null}
                  </div>
                  <dl className="mt-4 grid gap-3 text-caption sm:grid-cols-3">
                    <Meta label={tc('labels.hash')}>
                      <Mono copy>{v.bodySha256.slice(0, 16)}</Mono>
                    </Meta>
                    <Meta label={t('detail.versions.keyId')}>
                      <Mono>{v.keyId.split('#').pop() ?? v.keyId}</Mono>
                    </Meta>
                    <Meta label={tc('labels.signature')}>
                      <Mono>{`${v.signature.slice(0, 16)}…`}</Mono>
                    </Meta>
                  </dl>
                  {diff ? (
                    <div className="mt-4 border-t border-border pt-3">
                      <div className="text-label font-medium text-subtle">
                        {t('detail.versions.diff', { version: prev?.version ?? 0 })}
                      </div>
                      {changedKeys.length === 0 ? (
                        <p className="mt-1 text-caption text-muted">{t('detail.versions.noChanges')}</p>
                      ) : (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {diff.changed.map((k) => (
                            <li key={`c-${k}`}>
                              <Badge tone="info">{attrLabel(k, locale)}</Badge>
                            </li>
                          ))}
                          {diff.added.map((k) => (
                            <li key={`a-${k}`}>
                              <Badge tone="success">+ {attrLabel(k, locale)}</Badge>
                            </li>
                          ))}
                          {diff.removed.map((k) => (
                            <li key={`r-${k}`}>
                              <Badge tone="danger">− {attrLabel(k, locale)}</Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </Card>
              )
            })}
          </div>
        )
      ) : null}

      {tab === 'activity' ? (
        events.length === 0 ? (
          <Card>
            <EmptyState icon={FileClock} title={t('detail.activity.empty')} />
          </Card>
        ) : (
          <Card padded={false}>
            <ol className="divide-y divide-border">
              {events.map(({ e, actorName }) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-caption">
                    {e.fromState ? (
                      <>
                        <StatusBadge status={e.fromState} />
                        <span aria-hidden className="text-subtle">
                          →
                        </span>
                      </>
                    ) : null}
                    <StatusBadge status={e.toState} />
                    {e.note ? <span className="text-muted">{e.note}</span> : null}
                  </div>
                  <div className="text-label text-subtle">
                    {actorName ?? t('detail.activity.system')} ·{' '}
                    <span className="tabular-nums">{fmtDate(e.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        )
      ) : null}

      {tab === 'qr' ? (
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/passports/${p.id}/qr.svg`}
              alt={t('detail.qr.alt', { upi: p.upi })}
              width={240}
              height={240}
              className="mx-auto size-60 rounded-control border border-border bg-surface p-2"
            />
            <a
              href={`/api/passports/${p.id}/qr.svg?download=1`}
              download={`${p.upi}-qr.svg`}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-control border border-strong px-3 py-2 text-caption font-medium text-fg hover:bg-surface-2"
            >
              <Download aria-hidden className="size-4" />
              {t('detail.qr.download')}
            </a>
            {!isPublic ? <p className="mt-3 text-label text-warning">{t('detail.qr.notPublished')}</p> : null}
          </Card>
          <Card title={t('detail.qr.title')} description={t('detail.qr.hint')}>
            <dl className="grid gap-4">
              <Meta label={t('detail.qr.publicUrl')}>
                <Mono copy>{publicUrl}</Mono>
              </Meta>
              <div>
                <dt className="text-label text-subtle">{t('detail.qr.views')}</dt>
                <dd className="mt-1 grid gap-2">
                  {(['public', 'customer', 'authority'] as const).map((v) => {
                    const path = v === 'public' ? publicPath : `${publicPath}?view=${v}`
                    return (
                      <div
                        key={v}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2"
                      >
                        <span className="text-caption text-fg">{t(`detail.qr.view.${v}`)}</span>
                        {isPublic ? (
                          <Link
                            href={path}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-caption text-accent hover:underline"
                          >
                            <span className="font-mono text-label">{path}</span>
                            <ExternalLink aria-hidden className="size-3.5" />
                          </Link>
                        ) : (
                          <span className="font-mono text-label text-subtle">{path}</span>
                        )}
                      </div>
                    )
                  })}
                </dd>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/passports/${p.id}/verify`}
                  target="_blank"
                  rel="noopener"
                  className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  <ShieldCheck aria-hidden className="size-4" />
                  {t('detail.qr.verify')}
                </a>
                <a
                  href={`/api/passports/${p.id}/body.json`}
                  target="_blank"
                  rel="noopener"
                  className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                >
                  <FileJson aria-hidden className="size-4" />
                  {t('detail.qr.json')}
                </a>
              </div>
            </dl>
          </Card>
        </div>
      ) : null}
    </div>
  )
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-label text-subtle">{label}</dt>
      <dd className="mt-0.5 truncate text-body text-fg">{children}</dd>
    </div>
  )
}

function attrLabel(key: string, locale: string): string {
  const d = ATTRIBUTE_BY_KEY[key]
  return d ? (locale === 'zh-CN' ? d.labelZh : d.label) : key
}

function valueText(a: PassportAttribute, key: string, locale: string, tc: (k: string) => string): string {
  const v = a.value
  if (v === null) return '—'
  if (typeof v === 'object') return v.name
  if (typeof v === 'boolean') return v ? tc('labels.yes') : tc('labels.no')
  if (key === 'product.form') return tc(`forms.${String(v)}`)
  if (key === 'origin.route') return tc(`routes.${String(v)}`)
  const def = ATTRIBUTE_BY_KEY[key]
  const opt = def?.options?.find((o) => o.value === String(v))
  if (opt) return locale === 'zh-CN' ? opt.labelZh : opt.label
  if (typeof v === 'number') {
    const s = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(v)
    const unit = a.unit ?? def?.unit
    return unit ? (unit === '%' ? `${s}%` : `${s} ${unit}`) : s
  }
  return String(v)
}
