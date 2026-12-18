import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { ChevronRight, Cylinder, FileBadge2, Flame, Layers, MapPin, Plus } from 'lucide-react'
import { ButtonLink, EmptyState, Mono, PageHeader, Progress } from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import type { DataSetVersion } from '@/server/db/schema'
import {
  completenessMany,
  resolveAttributesMany,
  traceChains,
  type Completeness,
  type CompletenessInput,
} from '@/server/services/datapoints'
import { listHeats, productionOptions, type HeatView, type TraceNode } from '@/server/services/production'
import { CHEMISTRY_KEYS } from './chemistry'
import { ChemistryButton } from './_components/chemistry-form'
import { RecordHeatButton } from './_components/record-heat'
import { APP_TIME_ZONE } from '@/lib/datetime'

export async function generateMetadata() {
  const t = await getTranslations('production')
  return { title: t('title') }
}

const MAX_COILS = 36

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; q?: string }>
}) {
  const ctx = await requireTenant()
  const t = await getTranslations('production')
  const locale = await getLocale()
  const sp = await searchParams
  const [opts, heats] = await Promise.all([
    productionOptions(ctx.tenantId),
    listHeats(ctx.tenantId, { productId: sp.product || undefined, q: sp.q }),
  ])
  const canRecord = can(ctx, 'production.record')
  const canPassport = can(ctx, 'passport.create')
  const dsByProduct = new Map(opts.products.map((p) => [p.id, p.ds as DataSetVersion]))

  // completeness per coil (leaf) and chemistry per heat, batched: a fixed
  // number of queries however many heats and coils are on screen
  const shown = heats.slice(0, 20).filter((h): h is HeatView & { productId: string } => !!h.productId)
  const known: TraceNode['unit'][] = []
  const collect = (n: TraceNode) => {
    known.push(n.unit)
    n.children.forEach(collect)
  }
  heats.forEach(collect)
  const coilInputs: { unitId: string; input: CompletenessInput }[] = []
  let budget = MAX_COILS
  for (const h of shown) {
    const ds = dsByProduct.get(h.productId) ?? '1.5'
    const leaves: TraceNode[] = []
    const walk = (n: TraceNode) => {
      if (n.children.length) n.children.forEach(walk)
      else if (n !== h) leaves.push(n)
    }
    walk(h)
    const batch = leaves.slice(0, Math.max(0, budget))
    budget -= batch.length
    for (const leaf of batch)
      coilInputs.push({
        unitId: leaf.unit.id,
        input: { productId: h.productId, dataSetVersion: ds, traceUnitId: leaf.unit.id },
      })
  }
  const chains = await traceChains(
    ctx.tenantId,
    [...shown.map((h) => h.unit.id), ...coilInputs.map((c) => c.unitId)],
    known,
  )
  const [heatResolved, stats] = await Promise.all([
    resolveAttributesMany(
      ctx.tenantId,
      shown.map((h) => ({ productId: h.productId, traceUnitId: h.unit.id })),
      { chains },
    ),
    completenessMany(
      ctx.tenantId,
      coilInputs.map((c) => c.input),
      { known },
    ),
  ])
  const chemistry = new Map<string, Record<string, string>>()
  shown.forEach((h, i) => {
    const resolved = heatResolved[i] ?? {}
    const chem: Record<string, string> = {}
    for (const k of CHEMISTRY_KEYS) {
      const r = resolved[k]
      if (r && r.subjectType === 'trace_unit' && (typeof r.value === 'number' || typeof r.value === 'string'))
        chem[k] = String(r.value)
    }
    chemistry.set(h.unit.id, chem)
  })
  const coilStats = new Map<string, Completeness>()
  coilInputs.forEach((c, i) => {
    const st = stats[i]
    if (st) coilStats.set(c.unitId, st)
  })

  const today = new Date()
  const ymd = `${String(today.getFullYear()).slice(2)}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`
  const todays = heats.filter((h) => h.unit.code.includes(ymd)).length
  const suggestedCode = `H${ymd}${String(todays + 1).padStart(2, '0')}`
  const sitesForForm = opts.meltShops.length ? opts.meltShops : opts.sites
  const totalT = heats.reduce((s, h) => s + (h.unit.quantityT ?? 0), 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          canRecord ? (
            <RecordHeatButton
              options={{
                products: opts.products,
                sites: sitesForForm.map((s) => ({ id: s.id, name: s.name, nameZh: s.nameZh, function: s.function })),
              }}
              suggestedCode={suggestedCode}
            />
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label={t('filterProduct')} className="flex flex-wrap gap-1.5">
          <FilterChip href="/console/production" active={!sp.product} label={t('allProducts')} />
          {opts.products.map((p) => (
            <FilterChip
              key={p.id}
              href={`/console/production?product=${p.id}`}
              active={sp.product === p.id}
              label={pick(locale, p.name, p.nameZh)}
            />
          ))}
        </nav>
        <form action="/console/production" className="flex items-center gap-2">
          {sp.product ? <input type="hidden" name="product" value={sp.product} /> : null}
          <label htmlFor="prod-q" className="sr-only">
            {t('search')}
          </label>
          <input
            id="prod-q"
            name="q"
            defaultValue={sp.q ?? ''}
            placeholder={t('search')}
            className="h-8 w-56 rounded-control border border-border bg-surface px-3 font-mono text-[13px] text-fg outline-none placeholder:font-sans placeholder:text-subtle focus:border-accent"
          />
        </form>
      </div>

      {heats.length > 0 ? (
        <p className="text-caption text-muted tabular-nums">
          {t('summary', { heats: heats.length, tonnes: Math.round(totalT).toLocaleString(locale) })}
        </p>
      ) : null}

      {heats.length === 0 ? (
        <div className="card-surface p-10">
          <EmptyState
            icon={Flame}
            title={sp.q || sp.product ? t('empty.filtered') : t('empty.title')}
            description={sp.q || sp.product ? undefined : t('empty.description')}
            action={
              canRecord && !sp.q && !sp.product ? (
                <RecordHeatButton
                  options={{
                    products: opts.products,
                    sites: sitesForForm.map((s) => ({
                      id: s.id,
                      name: s.name,
                      nameZh: s.nameZh,
                      function: s.function,
                    })),
                  }}
                  suggestedCode={suggestedCode}
                />
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {heats.map((h, i) => (
            <HeatCard
              key={h.unit.id}
              heat={h}
              open={i === 0}
              locale={locale}
              coilStats={coilStats}
              chemistry={chemistry.get(h.unit.id) ?? {}}
              canRecord={
                canRecord && !!h.productId && can(ctx, 'production.record', { type: 'product', id: h.productId })
              }
              canPassport={canPassport}
              t={t}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'production'>>>

function FilterChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-full border px-3 py-1 text-caption transition-colors',
        active
          ? 'border-accent/30 bg-accent-soft text-accent'
          : 'border-border bg-surface text-muted hover:border-strong hover:text-fg',
      )}
    >
      {label}
    </Link>
  )
}

function HeatCard({
  heat,
  open,
  locale,
  coilStats,
  chemistry,
  canRecord,
  canPassport,
  t,
}: {
  heat: HeatView
  open: boolean
  locale: string
  coilStats: Map<string, Completeness>
  chemistry: Record<string, string>
  canRecord: boolean
  canPassport: boolean
  t: T
}) {
  const u = heat.unit
  const slabs = heat.children
  const coilCount = slabs.reduce((s, c) => s + Math.max(1, c.children.length), 0)
  return (
    <li className="overflow-hidden card-surface">
      <details open={open} className="group/heat">
        <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 hover:bg-surface-2/50 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="size-4 shrink-0 text-subtle transition-transform group-open/heat:rotate-90"
            aria-hidden
          />
          <span className="grid size-9 shrink-0 place-items-center rounded-control border border-border bg-surface-2 text-muted">
            <Flame className="size-4" aria-hidden />
          </span>
          <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-x-6 gap-y-1 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_90px_minmax(0,1fr)_110px_90px]">
            <div className="min-w-0">
              <p className="eyebrow">{t('kind.heat')}</p>
              <Mono className="text-[15px] font-medium text-fg">{u.code}</Mono>
            </div>
            <p className="min-w-0 truncate text-sm text-fg">
              {pick(locale, heat.productName, heat.productNameZh) || '—'}
            </p>
            <p className="text-sm text-fg tabular-nums">
              {u.quantityT != null ? `${u.quantityT.toLocaleString(locale)} t` : '—'}
            </p>
            <p className="flex min-w-0 items-center gap-1 truncate text-caption text-muted">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{pick(locale, heat.siteName, heat.siteNameZh) || '—'}</span>
            </p>
            <p className="text-caption text-muted tabular-nums">
              {u.producedAt
                ? u.producedAt.toLocaleDateString(locale, {
                    timeZone: APP_TIME_ZONE,
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })
                : '—'}
            </p>
            <p className="flex items-center gap-1 text-caption text-muted tabular-nums">
              <FileBadge2 className="size-3.5 shrink-0" aria-hidden />
              {t('passportsCount', { count: heat.totalPassports })}
            </p>
          </div>
        </summary>

        <div className="border-t border-border bg-surface-2/40 px-5 py-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-caption font-medium text-fg">{t('chemistry.label')}</span>
              {CHEMISTRY_KEYS.map((k) => {
                const a = ATTRIBUTE_BY_KEY[k]
                const sym = a?.label.match(/\(([A-Za-z]+)\)/)?.[1] ?? k
                return (
                  <span key={k} className="text-caption tabular-nums">
                    <span className="text-subtle">{sym}</span>{' '}
                    <span className={chemistry[k] ? 'text-fg' : 'text-subtle'}>{chemistry[k] ?? '—'}</span>
                  </span>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              {canRecord ? <ChemistryButton heatId={u.id} heatCode={u.code} current={chemistry} /> : null}
            </div>
          </div>

          {slabs.length === 0 ? (
            <p className="rounded-control border border-dashed border-border px-4 py-6 text-center text-caption text-subtle">
              {t('noSlabs')}
            </p>
          ) : (
            <ol className="flex flex-col gap-2" aria-label={t('tree', { count: coilCount })}>
              {slabs.map((slab) => (
                <li key={slab.unit.id} className="rounded-card border border-border bg-surface">
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <Layers className="size-4 shrink-0 text-subtle" aria-hidden />
                    <span className="text-label text-subtle">{t(`kind.${slab.unit.kind}`)}</span>
                    <Mono className="text-[13px]">{slab.unit.code}</Mono>
                    <span className="ml-auto text-caption text-muted tabular-nums">
                      {slab.unit.quantityT != null ? `${slab.unit.quantityT.toLocaleString(locale)} t` : ''}
                    </span>
                  </div>
                  {slab.children.length ? (
                    <ul className="border-t border-border">
                      {slab.children.map((coil) => (
                        <CoilRow
                          key={coil.unit.id}
                          node={coil}
                          stats={coilStats.get(coil.unit.id)}
                          locale={locale}
                          canPassport={canPassport}
                          t={t}
                        />
                      ))}
                    </ul>
                  ) : coilStats.get(slab.unit.id) ? (
                    <ul className="border-t border-border">
                      <CoilRow
                        node={slab}
                        stats={coilStats.get(slab.unit.id)}
                        locale={locale}
                        canPassport={canPassport}
                        t={t}
                      />
                    </ul>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </details>
    </li>
  )
}

function CoilRow({
  node,
  stats,
  locale,
  canPassport,
  t,
}: {
  node: TraceNode
  stats: Completeness | undefined
  locale: string
  canPassport: boolean
  t: T
}) {
  const u = node.unit
  const pct = stats && stats.total ? Math.round((stats.filled / stats.total) * 100) : 0
  const tone = !stats ? 'neutral' : stats.missingMandatory.length === 0 ? 'success' : pct >= 60 ? 'warning' : 'danger'
  return (
    <li className="grid grid-cols-1 items-center gap-3 px-4 py-3 pl-11 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] [&+&]:border-t [&+&]:border-border">
      <div className="flex min-w-0 items-center gap-3">
        <Cylinder className="size-4 shrink-0 text-subtle" aria-hidden />
        <span className="text-label text-subtle">{t(`kind.${u.kind}`)}</span>
        <Mono className="truncate text-[13px] text-fg">{u.code}</Mono>
        {u.quantityT != null ? (
          <span className="text-caption text-muted tabular-nums">{u.quantityT.toLocaleString(locale)} t</span>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center gap-3">
        {stats ? (
          <>
            <Progress
              value={stats.filled}
              max={stats.total}
              tone={tone}
              label={t('completeness')}
              className="w-full max-w-48"
            />
            <span className="shrink-0 text-caption text-fg tabular-nums">
              {stats.filled}/{stats.total}
            </span>
            <span
              className={cn(
                'shrink-0 truncate text-label',
                stats.missingMandatory.length ? 'text-warning' : 'text-success',
              )}
            >
              {stats.missingMandatory.length ? t('missing', { count: stats.missingMandatory.length }) : t('ready')}
            </span>
          </>
        ) : (
          <span className="text-caption text-subtle">—</span>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        {node.passportCount > 0 ? (
          <span className="inline-flex items-center gap-1 text-caption text-muted tabular-nums">
            <FileBadge2 className="size-3.5" aria-hidden />
            {node.passportCount}
          </span>
        ) : null}
        {canPassport ? (
          <ButtonLink
            href={`/console/passports/new?traceUnit=${u.id}`}
            variant={node.passportCount ? 'ghost' : 'secondary'}
            size="sm"
          >
            <Plus aria-hidden />
            {t('createPassport')}
          </ButtonLink>
        ) : null}
      </div>
    </li>
  )
}
