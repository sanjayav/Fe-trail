import {
  Activity,
  ArrowRight,
  Barcode,
  CheckCircle2,
  ClipboardList,
  Cloud,
  Database,
  Factory,
  Globe2,
  Info,
  Leaf,
  Recycle,
  Search,
  Webhook,
} from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'

import { ConnectDialog } from './ConnectDialog'
import {
  CATEGORY_LABEL,
  INTEGRATIONS,
  type Integration,
  type IntegrationCategory,
  type IntegrationStatus,
} from './data'

export const revalidate = 30

interface PageProps {
  searchParams: Promise<{ category?: string; status?: string; q?: string }>
}

export default async function IntegrationsPage({ searchParams }: PageProps) {
  const params = await searchParams
  const cat = (params.category ?? '') as IntegrationCategory | ''
  const stat = (params.status ?? '') as IntegrationStatus | ''
  const q = (params.q ?? '').trim().toLowerCase()

  const all = INTEGRATIONS
  const filtered = all.filter((i) => {
    if (cat && i.category !== cat) return false
    if (stat && i.status !== stat) return false
    if (q) {
      const blob = `${i.name} ${i.vendor} ${i.description} ${i.standards.join(' ')}`.toLowerCase()
      if (!blob.includes(q)) return false
    }
    return true
  })

  const counts = {
    total: all.length,
    connected: all.filter((i) => i.status === 'connected').length,
    configuring: all.filter((i) => i.status === 'configuring').length,
    disconnected: all.filter((i) => i.status === 'disconnected').length,
  }

  // Distribution per category for the sidebar count badges.
  const byCat: Record<IntegrationCategory, number> = {
    erp: 0,
    compliance: 0,
    telemetry: 0,
    supply_chain: 0,
    sustainability: 0,
    custom: 0,
  }
  for (const i of all) byCat[i.category]++

  function href(patch: { category?: string; status?: string }): string {
    const sp = new URLSearchParams()
    const nextCat = patch.category !== undefined ? patch.category : cat
    const nextStat = patch.status !== undefined ? patch.status : stat
    if (nextCat) sp.set('category', nextCat)
    if (nextStat) sp.set('status', nextStat)
    if (q) sp.set('q', q)
    const qs = sp.toString()
    return qs ? `/console/integrations?${qs}` : '/console/integrations'
  }

  const statusSegs: { value: '' | IntegrationStatus; label: string; count: number }[] = [
    { value: '', label: 'All', count: counts.total },
    { value: 'connected', label: 'Connected', count: counts.connected },
    { value: 'configuring', label: 'Configuring', count: counts.configuring },
    { value: 'disconnected', label: 'Not connected', count: counts.disconnected },
  ]

  return (
    <div className="page">
      <PageHeader
        title="Integrations"
        lede="Connect external systems to the zinc and lead passport workflow — ERP, telemetry, regulatory registries, supply-chain dataspaces and sustainability schemes."
        actions={
          <>
            <a
              href="https://help.passport.hzlindia.com/connectors"
              target="_blank"
              rel="noreferrer"
              className="btn-ghost"
            >
              Connector docs ↗
            </a>
            <a href="#all" className="btn-primary">
              Browse marketplace
            </a>
          </>
        }
      />

      {/* Tenant profile note */}
      <p className="mb-6 flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-4 py-3 text-[13px] leading-[1.55] text-[var(--fg-muted)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-subtle)]" aria-hidden />
        <span>
          <span className="font-medium text-[var(--fg-default)]">
            Connector provisioning follows your tenant profile.
          </span>{' '}
          Deployment model: shared C6 Trail cloud · Integration mode: standard. Defaults are derived
          from this profile and can be overridden per connector.
        </span>
      </p>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <nav className="seg max-w-full overflow-x-auto" aria-label="Filter by status">
          {statusSegs.map((sg) => (
            <a
              key={sg.label}
              href={href({ status: sg.value })}
              className="seg-item"
              aria-current={stat === sg.value ? 'page' : undefined}
            >
              {sg.label}
              <span className="seg-count">{sg.count}</span>
            </a>
          ))}
        </nav>
        <form action="/console/integrations" method="get" className="relative w-full max-w-[320px]">
          {cat ? <input type="hidden" name="category" value={cat} /> : null}
          {stat ? <input type="hidden" name="status" value={stat} /> : null}
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-faint)]"
            aria-hidden
          />
          <input
            type="search"
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Search name, vendor or standard"
            aria-label="Search connectors"
            className="h-8 w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-8 pr-3 text-[13px] text-[var(--fg-default)] placeholder:text-[var(--fg-faint)] focus:border-[var(--color-accent)] focus:outline-none"
          />
        </form>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-1" aria-label="Filter by category">
        <CategoryLink label="All categories" active={!cat} href={href({ category: '' })} />
        {(Object.keys(CATEGORY_LABEL) as IntegrationCategory[]).map((c) => (
          <CategoryLink
            key={c}
            label={CATEGORY_LABEL[c]}
            count={byCat[c]}
            active={cat === c}
            href={href({ category: c })}
          />
        ))}
        <span className="tabular ml-auto text-[13px] text-[var(--fg-subtle)]">
          {filtered.length} of {all.length} connectors
        </span>
      </div>

      {/* Cards grid */}
      <section className="grid scroll-mt-20 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" id="all">
        {filtered.length === 0 && (
          <div className="panel col-span-full px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[var(--fg-default)]">No connectors match these filters</p>
            <a href="/console/integrations" className="mt-1 inline-block text-[13px] text-[var(--color-accent)] hover:underline">
              Clear filters
            </a>
          </div>
        )}
        {filtered.map((i) => (
          <IntegrationCard key={i.id} integration={i} />
        ))}
      </section>

      {/* Data flow diagram */}
      <section className="panel mt-8 overflow-hidden">
        <header className="panel-head">
          <div>
            <p className="panel-title">How C6 Trail wires it together</p>
            <p className="panel-sub">
              Every connector either feeds the passport pipeline or consumes from it: ingest → publish → distribute.
            </p>
          </div>
        </header>
        <div className="grid grid-cols-1 gap-px bg-[var(--surface-divider)] md:grid-cols-3">
          <FlowColumn
            title="Ingest"
            next
            lanes={[
              { label: 'ERP · SAP / Oracle', sub: 'BOM · batch · serial', icon: <Database className="h-3.5 w-3.5" /> },
              {
                label: 'Telemetry · MES / IoT',
                sub: 'Roaster temp · EW current · cathode cycle',
                icon: <Factory className="h-3.5 w-3.5" />,
              },
              { label: 'Sustainability · IZA Zinc Mark', sub: 'EPD · CFP statement', icon: <Recycle className="h-3.5 w-3.5" /> },
            ]}
          />
          <FlowColumn
            title="Pipeline"
            next
            lanes={[
              { label: 'C6 Trail authoring', sub: 'Drafts · attribute fill · disclosure', icon: <ClipboardList className="h-3.5 w-3.5" /> },
              { label: 'Sign & anchor', sub: 'Ed25519 + body SHA-256', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
              { label: 'Audit log', sub: 'Hash-chained · append-only', icon: <Activity className="h-3.5 w-3.5" /> },
            ]}
          />
          <FlowColumn
            title="Distribute"
            lanes={[
              { label: 'EU CBAM Registry', sub: 'Quarterly declarations', icon: <Globe2 className="h-3.5 w-3.5" /> },
              { label: 'Catena-X / EDC', sub: 'OEM dataspace push', icon: <Webhook className="h-3.5 w-3.5" /> },
              { label: 'GS1 Resolver', sub: 'Public passport URL', icon: <Barcode className="h-3.5 w-3.5" /> },
            ]}
          />
        </div>
      </section>
    </div>
  )
}

// ── Subcomponents ─────────────────────────────────────────────────────────

function CategoryLink({
  label,
  count,
  active,
  href,
}: {
  label: string
  count?: number
  active: boolean
  href: string
}) {
  return (
    <a
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`inline-flex h-7 items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 text-[13px] transition-colors ${
        active
          ? 'bg-[var(--surface-selected)] font-medium text-[var(--color-accent)]'
          : 'text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg-default)]'
      }`}
    >
      {label}
      {typeof count === 'number' && count > 0 && (
        <span className="tabular text-[11px] text-[var(--fg-subtle)]">{count}</span>
      )}
    </a>
  )
}

function IntegrationCard({ integration }: { integration: Integration }) {
  const stateInfo = STATUS_INFO[integration.status]
  return (
    <article className="panel flex flex-col">
      <header className="flex items-start gap-3 px-[18px] pt-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-recessed)] text-[var(--fg-muted)]">
          <BrandIcon kind={integration.iconKind} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] font-semibold text-[var(--fg-default)]">{integration.name}</h3>
          <p
            className="truncate text-[12px] text-[var(--fg-subtle)]"
            title={`${integration.vendor} · ${CATEGORY_LABEL[integration.category]}`}
          >
            {integration.vendor} · {CATEGORY_LABEL[integration.category]}
          </p>
        </div>
        <Chip tone={stateInfo.tone}>{stateInfo.label}</Chip>
      </header>

      <p className="mt-3 line-clamp-3 flex-1 px-[18px] text-[13px] leading-[1.55] text-[var(--fg-muted)]">
        {integration.description}
      </p>

      <ul className="mt-3 flex flex-wrap gap-1.5 px-[18px]">
        {integration.standards.slice(0, 4).map((s) => (
          <li key={s}>
            <Chip tone="neutral" plain className="!h-5 !text-[11px]">
              {s}
            </Chip>
          </li>
        ))}
      </ul>

      <footer className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--surface-divider)] px-[18px] py-3">
        <p className="min-w-0 truncate text-[12px] text-[var(--fg-subtle)]">
          {integration.status === 'connected' ? (
            <>
              <span className="tabular font-medium text-[var(--fg-default)]">
                {(integration.recordsSynced ?? 0).toLocaleString()} records
              </span>{' '}
              · last sync {formatRelative(integration.lastSyncAt)}
            </>
          ) : integration.status === 'configuring' ? (
            <>
              <span className="font-medium text-[var(--fg-default)]">Awaiting credentials</span> ·{' '}
              {integration.fields.length} fields required
            </>
          ) : (
            <>{integration.capabilities.length} capabilities · ready to enable</>
          )}
        </p>
        <ConnectDialog
          integration={integration}
          triggerLabel={
            integration.status === 'connected'
              ? 'Configure'
              : integration.status === 'configuring'
                ? 'Resume setup'
                : 'Connect'
          }
        />
      </footer>
    </article>
  )
}

const STATUS_INFO: Record<IntegrationStatus, { label: string; tone: BadgeTone }> = {
  connected: { label: 'Connected', tone: 'success' },
  configuring: { label: 'Configuring', tone: 'warning' },
  disconnected: { label: 'Not connected', tone: 'neutral' },
}

function BrandIcon({ kind }: { kind: Integration['iconKind'] }) {
  switch (kind) {
    case 'erp':
      return <Database className="h-4 w-4" />
    case 'eu':
      return <Globe2 className="h-4 w-4" />
    case 'auto':
      return <Webhook className="h-4 w-4" />
    case 'factory':
      return <Factory className="h-4 w-4" />
    case 'recycle':
      return <Recycle className="h-4 w-4" />
    case 'database':
      return <Database className="h-4 w-4" />
    case 'cloud':
      return <Cloud className="h-4 w-4" />
    case 'barcode':
      return <Barcode className="h-4 w-4" />
    case 'leaf':
      return <Leaf className="h-4 w-4" />
    case 'webhook':
      return <Webhook className="h-4 w-4" />
  }
}

function FlowColumn({
  title,
  next,
  lanes,
}: {
  title: string
  next?: boolean
  lanes: { label: string; sub: string; icon: React.ReactNode }[]
}) {
  return (
    <div className="bg-[var(--surface-raised)] px-[18px] py-4">
      <p className="mb-3 flex items-center gap-1.5 text-[12px] font-medium text-[var(--fg-subtle)]">
        {title}
        {next ? <ArrowRight className="h-3 w-3 text-[var(--fg-faint)]" aria-hidden /> : null}
      </p>
      <ul className="space-y-2">
        {lanes.map((l) => (
          <li
            key={l.label}
            className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--surface-border)] px-3 py-2"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--surface-recessed)] text-[var(--fg-muted)]">
              {l.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium text-[var(--fg-default)]">{l.label}</span>
              <span className="block truncate text-[12px] text-[var(--fg-subtle)]">{l.sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const ms = Date.now() - d.getTime()
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const day = Math.floor(h / 24)
  if (day < 14) return `${day}d ago`
  return iso.slice(0, 10)
}
