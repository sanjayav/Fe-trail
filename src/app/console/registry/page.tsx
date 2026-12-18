import Link from 'next/link'
import { Suspense } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'
import { ChevronRight, Database, FileSearch, GitBranch, ShieldCheck } from 'lucide-react'
import { EmptyState, Mono, PageHeader, Stat, Table, TableCard, TBody, TD, TH, THead, TR } from '@/components/ui'
import { GROUP_LABELS, type AttrGroup } from '@/domain/datasets'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import type { SourceKind, Verification } from '@/server/db/schema'
import { listRegistry, SUBJECT_TYPES, type RegistryRow, type SubjectType } from '@/server/services/datapoints'
import { EvidenceLink, SourceBadge, ValueText, VerificationBadge } from '../tasks/_components/flow-ui'
import { RegistryFilters } from './_components/filters'
import { LineagePanel } from './_components/lineage-panel'
import { APP_TIME_ZONE } from '@/lib/datetime'

export async function generateMetadata() {
  const t = await getTranslations('registry')
  return { title: t('title') }
}

const VERIFICATIONS: Verification[] = ['unverified', 'self_declared', 'reviewed', 'third_party_verified', 'rejected']
const SOURCES: SourceKind[] = ['manual', 'supplier', 'lab', 'calculation', 'erp', 'default']

type SP = { subject?: string; group?: string; verification?: string; source?: string; q?: string; dp?: string }

export default async function RegistryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireTenant()
  const t = await getTranslations('registry')
  const tt = await getTranslations('tasks')
  const locale = await getLocale()
  const sp = await searchParams

  const filter = {
    subjectType: SUBJECT_TYPES.includes(sp.subject as SubjectType) ? (sp.subject as SubjectType) : undefined,
    group: sp.group && sp.group in GROUP_LABELS ? (sp.group as AttrGroup) : undefined,
    verification: VERIFICATIONS.includes(sp.verification as Verification)
      ? (sp.verification as Verification)
      : undefined,
    sourceKind: SOURCES.includes(sp.source as SourceKind) ? (sp.source as SourceKind) : undefined,
    q: sp.q,
  }
  const [rows, everything] = await Promise.all([
    listRegistry(ctx.tenantId, filter),
    filter.subjectType || filter.group || filter.verification || filter.sourceKind || filter.q
      ? listRegistry(ctx.tenantId)
      : Promise.resolve(null),
  ])
  const all = everything ?? rows
  const verified = all.filter((r) => r.verification === 'reviewed' || r.verification === 'third_party_verified').length
  const thirdParty = all.filter((r) => r.verification === 'third_party_verified').length
  const withEvidence = all.filter((r) => r.evidenceFileId).length
  const revised = all.filter((r) => r.versions > 1).length

  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) if (v && k !== 'dp') qs.set(k, v)
  const base = qs.toString() ? `/console/registry?${qs.toString()}` : '/console/registry'
  const rowHref = (id: string) => `${base}${base.includes('?') ? '&' : '?'}dp=${id}`

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t('stats.points')} value={all.length.toLocaleString(locale)} hint={t('stats.pointsHint')} />
        <Stat
          label={t('stats.verified')}
          value={all.length ? `${Math.round((verified / all.length) * 100)}%` : '—'}
          hint={t('stats.verifiedHint', { count: thirdParty })}
        />
        <Stat label={t('stats.evidence')} value={withEvidence.toLocaleString(locale)} hint={t('stats.evidenceHint')} />
        <Stat label={t('stats.revised')} value={revised.toLocaleString(locale)} hint={t('stats.revisedHint')} />
      </div>

      <TableCard
        toolbar={
          <Suspense>
            <RegistryFilters
              subjectTypes={SUBJECT_TYPES.map((s) => ({ value: s, label: t(`subjectType.${s}`) }))}
              groups={(Object.keys(GROUP_LABELS) as AttrGroup[]).map((g) => ({
                value: g,
                label: locale === 'zh-CN' ? GROUP_LABELS[g].zh : GROUP_LABELS[g].en,
              }))}
              verifications={VERIFICATIONS.map((v) => ({ value: v, label: tt(`verification.${v}`) }))}
              sources={SOURCES.map((s) => ({ value: s, label: tt(`source.${s}`) }))}
            />
          </Suspense>
        }
        footer={rows.length ? t('footer', { count: rows.length }) : undefined}
      >
        {rows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              icon={all.length ? FileSearch : Database}
              title={all.length ? t('empty.filtered') : t('empty.title')}
              description={all.length ? t('empty.filteredHint') : t('empty.description')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <TR>
                  <TH>{t('cols.attribute')}</TH>
                  <TH>{t('cols.subject')}</TH>
                  <TH>{t('cols.value')}</TH>
                  <TH>{t('cols.source')}</TH>
                  <TH>{t('cols.verification')}</TH>
                  <TH>{t('cols.submittedBy')}</TH>
                  <TH>{t('cols.date')}</TH>
                  <TH>{t('cols.evidence')}</TH>
                  <TH>
                    <span className="sr-only">{t('cols.lineage')}</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {rows.slice(0, 500).map((r) => (
                  <RegistryTableRow
                    key={r.id}
                    r={r}
                    locale={locale}
                    href={rowHref(r.id)}
                    selected={sp.dp === r.id}
                    t={t}
                  />
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </TableCard>

      <p className="flex items-center gap-2 text-caption text-subtle">
        <ShieldCheck className="size-3.5" aria-hidden />
        {t('trustNote')}
      </p>

      {sp.dp ? <LineagePanel tenantId={ctx.tenantId} dataPointId={sp.dp} closeHref={base} locale={locale} /> : null}
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'registry'>>>

function RegistryTableRow({
  r,
  locale,
  href,
  selected,
  t,
}: {
  r: RegistryRow
  locale: string
  href: string
  selected: boolean
  t: T
}) {
  const label = r.attr ? pick(locale, r.attr.label, r.attr.labelZh) : r.attributeKey
  const other = r.attr ? (locale === 'zh-CN' ? r.attr.label : r.attr.labelZh) : null
  const subjectName =
    r.subjectType === 'product' || r.subjectType === 'party' || r.subjectType === 'site'
      ? pick(locale, r.subjectName, r.subjectNameZh)
      : null
  const kindLabel =
    r.subjectType === 'trace_unit' && r.subjectKind
      ? t(`traceKind.${r.subjectKind}`)
      : t(`subjectType.${r.subjectType}`)
  return (
    <TR className={selected ? 'bg-accent-soft' : 'group'}>
      <TD className="max-w-[260px]">
        <Link href={href} scroll={false} className="block min-w-0 outline-none focus-visible:underline">
          <span className="block truncate font-medium text-fg group-hover:text-accent">{label}</span>
          {other ? <span className="block truncate text-label text-subtle">{other}</span> : null}
        </Link>
      </TD>
      <TD className="max-w-[220px]">
        <span className="block text-label text-subtle">{kindLabel}</span>
        {subjectName ? (
          <span className="block truncate text-sm text-fg">{subjectName}</span>
        ) : r.subjectCode ? (
          <Mono className="text-[13px]">{r.subjectCode}</Mono>
        ) : (
          <span className="text-subtle">—</span>
        )}
      </TD>
      <TD className="max-w-[220px]">
        <ValueText value={r.value} unit={r.unit} className="block truncate" />
        {r.versions > 1 ? (
          <span className="mt-0.5 inline-flex items-center gap-1 text-label text-subtle">
            <GitBranch className="size-3" aria-hidden />
            {t('versions', { count: r.versions })}
          </span>
        ) : null}
      </TD>
      <TD>
        <SourceBadge source={r.sourceKind} />
      </TD>
      <TD>
        <VerificationBadge verification={r.verification} />
      </TD>
      <TD className="max-w-[180px]">
        <span className="block truncate text-sm text-fg">{r.submittedByParty ?? r.submittedBy ?? '—'}</span>
        {r.submittedByParty && r.submittedBy ? (
          <span className="block truncate text-label text-subtle">{r.submittedBy}</span>
        ) : null}
      </TD>
      <TD className="text-caption whitespace-nowrap text-muted tabular-nums">
        {r.createdAt.toLocaleDateString(locale, {
          timeZone: APP_TIME_ZONE,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })}
      </TD>
      <TD className="max-w-[140px]">
        <EvidenceLink fileId={r.evidenceFileId} />
      </TD>
      <TD>
        <Link
          href={href}
          scroll={false}
          aria-label={t('openLineage')}
          className="inline-flex size-7 items-center justify-center rounded-control text-subtle hover:bg-surface-2 hover:text-accent"
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </TD>
    </TR>
  )
}
