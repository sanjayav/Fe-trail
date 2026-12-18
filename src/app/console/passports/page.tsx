import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { FileBadge2, Plus, Search } from 'lucide-react'
import {
  Badge,
  ButtonLink,
  EmptyState,
  Mono,
  PageHeader,
  Progress,
  Select,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
  Tabs,
  Input,
  Button,
} from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { listPassports } from '@/server/services/passports'
import type { PassportState } from '@/server/db/schema'
import { APP_TIME_ZONE } from '@/lib/datetime'

const STATES: PassportState[] = ['draft', 'in_review', 'approved', 'published', 'suspended', 'revoked']

type Search = Promise<Record<string, string | string[] | undefined>>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ''
}

export default async function PassportsPage({ searchParams }: { searchParams: Search }) {
  const ctx = await requireTenant()
  const sp = await searchParams
  const [t, tc, locale] = await Promise.all([getTranslations('passports'), getTranslations('common'), getLocale()])

  const state = one(sp.state) as PassportState | ''
  const q = one(sp.q).toLowerCase()
  const product = one(sp.product)
  const dataSet = one(sp.dataSet)

  const all = await listPassports(ctx.tenantId)
  const counts = Object.fromEntries(STATES.map((s) => [s, all.filter((p) => p.state === s).length])) as Record<
    PassportState,
    number
  >
  const products = [...new Map(all.map((p) => [p.productId, p])).values()]

  const rows = all.filter(
    (p) =>
      (!state || p.state === state) &&
      (!product || p.productId === product) &&
      (!dataSet || p.dataSetVersion === dataSet) &&
      (!q ||
        [p.upi, p.heatCode ?? '', p.batchCode ?? '', p.productName, p.productNameZh ?? ''].some((s) =>
          s.toLowerCase().includes(q),
        )),
  )

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams()
    const merged = { state, q: one(sp.q), product, dataSet, ...patch }
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v)
    const s = p.toString()
    return s ? `/console/passports?${s}` : '/console/passports'
  }
  const fmtDate = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat(locale, {
          timeZone: APP_TIME_ZONE,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(d)
      : '—'
  const canCreate = can(ctx, 'passport.create')
  const filtered = state || q || product || dataSet

  return (
    <div>
      <PageHeader
        eyebrow={tc('app.name')}
        title={t('title')}
        description={t('description')}
        actions={
          canCreate ? (
            <ButtonLink href="/console/passports/new">
              <Plus aria-hidden className="size-4" />
              {t('new')}
            </ButtonLink>
          ) : null
        }
      />

      <Tabs
        label={t('title')}
        items={[
          { href: qs({ state: '' }), label: t('tabs.all'), active: !state, count: all.length },
          ...STATES.filter((s) => s !== 'approved' || counts.approved > 0)
            .filter((s) => (s !== 'suspended' && s !== 'revoked') || counts[s] > 0)
            .map((s) => ({ href: qs({ state: s }), label: tc(`status.${s}`), active: state === s, count: counts[s] })),
        ]}
      />

      <TableCard
        toolbar={
          <form method="get" action="/console/passports" className="flex flex-wrap items-center gap-2">
            {state ? <input type="hidden" name="state" value={state} /> : null}
            <div className="relative min-w-[220px] flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle"
              />
              <Input
                name="q"
                defaultValue={one(sp.q)}
                placeholder={t('filters.search')}
                aria-label={t('filters.search')}
                className="pl-8"
              />
            </div>
            <Select name="product" defaultValue={product} aria-label={t('filters.product')} className="w-auto">
              <option value="">{t('filters.product')}</option>
              {products.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {pick(locale, p.productName, p.productNameZh)}
                </option>
              ))}
            </Select>
            <Select name="dataSet" defaultValue={dataSet} aria-label={t('filters.dataSet')} className="w-auto">
              <option value="">{t('filters.dataSet')}</option>
              {['1.0', '1.5', '2.0'].map((v) => (
                <option key={v} value={v}>
                  {tc('dataSets.label', { version: v })}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary" size="sm">
              {t('filters.apply')}
            </Button>
            {filtered ? (
              <Link
                href="/console/passports"
                className="text-caption text-muted underline-offset-4 hover:text-fg hover:underline"
              >
                {tc('actions.clear')}
              </Link>
            ) : null}
          </form>
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={FileBadge2}
            title={all.length === 0 ? t('empty.title') : tc('empty.noResults')}
            description={all.length === 0 ? t('empty.description') : tc('empty.noResultsHint')}
            action={
              all.length === 0 && canCreate ? (
                <ButtonLink href="/console/passports/new">
                  <Plus aria-hidden className="size-4" />
                  {t('new')}
                </ButtonLink>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>{t('columns.upi')}</TH>
                <TH>{t('columns.product')}</TH>
                <TH>{t('columns.heatCoil')}</TH>
                <TH>{t('columns.dataSet')}</TH>
                <TH>{t('columns.state')}</TH>
                <TH numeric>{t('columns.version')}</TH>
                <TH>{t('columns.completeness')}</TH>
                <TH>{t('columns.published')}</TH>
                <TH numeric>{t('columns.scans')}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <Link href={`/console/passports/${p.id}`} className="font-medium text-fg hover:text-accent">
                      <Mono>{p.upi}</Mono>
                    </Link>
                  </TD>
                  <TD>
                    <div className="text-fg">{pick(locale, p.productName, p.productNameZh)}</div>
                    <div className="text-label text-subtle">
                      {p.gradeEn}
                      {p.gradeGb ? ` / ${p.gradeGb}` : ''}
                    </div>
                  </TD>
                  <TD>
                    <div className="flex flex-col">
                      <Mono>{p.heatCode ?? '—'}</Mono>
                      <span className="text-label text-subtle">
                        <Mono>{p.batchCode ?? '—'}</Mono>
                      </span>
                    </div>
                  </TD>
                  <TD>
                    <Badge tone="neutral">{p.dataSetVersion}</Badge>
                  </TD>
                  <TD>
                    <StatusBadge status={p.state} />
                  </TD>
                  <TD numeric>{p.currentVersion > 0 ? `v${p.currentVersion}` : '—'}</TD>
                  <TD>
                    <div className="flex min-w-[110px] items-center gap-2">
                      <Progress
                        value={p.completeness}
                        tone={p.completeness >= 100 ? 'success' : 'accent'}
                        label={t('columns.completeness')}
                        className="w-16"
                      />
                      <span className="text-label text-muted tabular-nums">{p.completeness}%</span>
                    </div>
                  </TD>
                  <TD className="whitespace-nowrap text-muted tabular-nums">{fmtDate(p.publishedAt)}</TD>
                  <TD numeric>{p.scans}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
    </div>
  )
}
