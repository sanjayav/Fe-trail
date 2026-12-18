import type { Route } from 'next'
import Link from 'next/link'
import { Search } from 'lucide-react'

export const revalidate = 30

/* ── partner registry ───────────────────────────────────────────────────
 * Anchored to HZL Sustainability Report FY 2024-25 p5: 6 mining assets +
 * 4 smelter / refinery / power assets in Rajasthan and Uttarakhand. Plus
 * recyclers (zinc + lead secondary streams) and auditors / verifiers.
 */
const PARTNERS = [
  // ── Mines (6) ────────────────────────────────────────────────────────
  {
    id: 'p-mine-ram',
    name: 'Rampura Agucha Mine',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 100,
    passportsCovered: 24,
    tags: ["World's Largest Zinc Mine", 'Bhilwara, Rajasthan', '4,000 KLD Water Plant'],
    lastUpdated: '2026-04-28',
  },
  {
    id: 'p-mine-skm',
    name: 'Sindesar Khurd Mine',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 92,
    passportsCovered: 24,
    tags: ['Underground Mining', "India's first BEV fleet", 'Rajsamand'],
    lastUpdated: '2026-04-25',
  },
  {
    id: 'p-mine-rdm',
    name: 'Rajpura Dariba Mine',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 96,
    passportsCovered: 18,
    tags: ['Scope-1 Water Positive', 'NITI Aayog certified', 'Rajsamand'],
    lastUpdated: '2026-04-22',
  },
  {
    id: 'p-mine-bkm',
    name: 'Bamnia Kalan Mine',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'configuring' as const,
    coverage: 0,
    passportsCovered: 0,
    tags: ['Early stage', 'Rajsamand', 'Capacity ramp'],
    lastUpdated: '2026-03-30',
  },
  {
    id: 'p-mine-zaw',
    name: 'Zawar Mines',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 88,
    passportsCovered: 12,
    tags: ['Dry Tailings Plant', 'Udaipur', '13 Mm³ water recovery'],
    lastUpdated: '2026-04-20',
  },
  {
    id: 'p-mine-kay',
    name: 'Kayad Mine',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 90,
    passportsCovered: 9,
    tags: ['Ajmer', 'Miyawaki plantation site'],
    lastUpdated: '2026-04-18',
  },

  // ── Smelters / Refineries (4) ───────────────────────────────────────
  {
    id: 'p-smelter-cha',
    name: 'Chanderiya Lead-Zinc Smelter',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 100,
    passportsCovered: 18,
    tags: ["World's Largest Single-Location Zn-Pb Smelter", 'RLE + ISP', 'Chittorgarh'],
    lastUpdated: '2026-05-01',
  },
  {
    id: 'p-smelter-dar',
    name: 'Dariba Smelting Complex',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 95,
    passportsCovered: 14,
    tags: ['Hydrometallurgical RLE', 'Dry Tailings Plant', 'Rajsamand'],
    lastUpdated: '2026-04-30',
  },
  {
    id: 'p-smelter-deb',
    name: 'Debari Zinc Smelter',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 90,
    passportsCovered: 8,
    tags: ['Cellhouse rating 7.16 (FY25)', 'Debari, Rajasthan'],
    lastUpdated: '2026-04-26',
  },
  {
    id: 'p-refinery-pmp',
    name: 'Pantnagar Metal Plant',
    type: 'Supplier' as const,
    domain: 'hzlindia.com',
    status: 'active' as const,
    coverage: 100,
    passportsCovered: 4,
    tags: ['Silver refinery', '100% Green Power', 'Rudrapur, Uttarakhand'],
    lastUpdated: '2026-04-29',
  },

  // ── Recyclers ───────────────────────────────────────────────────────
  {
    id: 'p-recycler-binani',
    name: 'Binani Zinc Recycling',
    type: 'Recycler' as const,
    domain: 'binaniindustries.com',
    status: 'active' as const,
    coverage: 78,
    passportsCovered: 6,
    tags: ['Post-Consumer Scrap', 'EAF dust → Waelz kiln'],
    lastUpdated: '2026-04-20',
  },
  {
    id: 'p-recycler-gravita',
    name: 'Gravita Lead Recycling',
    type: 'Recycler' as const,
    domain: 'gravitaindia.com',
    status: 'pending' as const,
    coverage: 0,
    passportsCovered: 0,
    tags: ['Closed-Loop Pb-Acid', 'Battery scrap recovery'],
    lastUpdated: '2026-04-15',
  },
  {
    id: 'p-recycler-ecobounty',
    name: 'EcoBounty (Jarosite to Construction)',
    type: 'Recycler' as const,
    domain: 'ecobounty.com',
    status: 'configuring' as const,
    coverage: 0,
    passportsCovered: 0,
    tags: ['R&D MoU', 'Jarosite → cement additives'],
    lastUpdated: '2026-04-10',
  },
  {
    id: 'p-recycler-vexl',
    name: 'VEXL Environ Projects',
    type: 'Recycler' as const,
    domain: 'vexl.in',
    status: 'configuring' as const,
    coverage: 0,
    passportsCovered: 0,
    tags: ['Pilot plant MoU', 'Smelter waste recovery'],
    lastUpdated: '2026-04-05',
  },

  // ── Auditors / Verifiers ────────────────────────────────────────────
  {
    id: 'p-auditor-srb',
    name: 'S. R. Batliboi & Co. LLP',
    type: 'Auditor' as const,
    domain: 'ey.com',
    status: 'active' as const,
    coverage: 100,
    passportsCovered: 24,
    tags: ['ISAE 3000 (Revised)', 'Sustainability Report assurance'],
    lastUpdated: '2026-09-26',
  },
  {
    id: 'p-auditor-dnv',
    name: 'DNV Business Assurance',
    type: 'Auditor' as const,
    domain: 'dnv.com',
    status: 'active' as const,
    coverage: 100,
    passportsCovered: 24,
    tags: ['ISO 14067:2018', 'EPD-IES-0006472:001 (EcoZen)'],
    lastUpdated: '2026-05-02',
  },
  {
    id: 'p-auditor-bv',
    name: 'Bureau Veritas',
    type: 'Auditor' as const,
    domain: 'bureauveritas.com',
    status: 'configuring' as const,
    coverage: 0,
    passportsCovered: 0,
    tags: ['CBAM Verification', 'BIS IS 209 / IS 27'],
    lastUpdated: '2026-04-18',
  },
]

type PartnerType = 'All' | 'Supplier' | 'Recycler' | 'Auditor'
type Partner = (typeof PARTNERS)[number]

const TYPES: PartnerType[] = ['All', 'Supplier', 'Recycler', 'Auditor']

interface PageProps {
  searchParams: Promise<{ type?: string; q?: string }>
}

export default async function SupplyChainPage({ searchParams }: PageProps) {
  const params = await searchParams
  const filterType = (TYPES as string[]).includes(params.type ?? '')
    ? (params.type as PartnerType)
    : 'All'
  const query = (params.q ?? '').trim().toLowerCase()

  const activePartners = PARTNERS.filter((p) => p.status === 'active')
  const avgCoverage =
    activePartners.length > 0
      ? Math.round(activePartners.reduce((s, p) => s + p.coverage, 0) / activePartners.length)
      : 0
  const openGaps = PARTNERS.filter((p) => p.status === 'active' && p.coverage < 100).length
  const totalPassports = activePartners.reduce((s, p) => s + p.passportsCovered, 0)

  const byType = filterType === 'All' ? PARTNERS : PARTNERS.filter((p) => p.type === filterType)
  const filtered = query
    ? byType.filter((p) =>
        [p.name, p.domain, ...p.tags].some((v) => v.toLowerCase().includes(query)),
      )
    : byType

  const typeHref = (t: PartnerType) => {
    const q = new URLSearchParams()
    if (t !== 'All') q.set('type', t)
    if (query) q.set('q', params.q ?? '')
    return q.toString() ? `/console/supply-chain?${q.toString()}` : '/console/supply-chain'
  }

  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="page-eyebrow">Value chain traceability</p>
          <h1 className="page-title mt-1">Supply chain</h1>
          <p className="page-lede">
            Upstream mines and smelters, end-of-life recyclers and conformity auditors that feed
            data into HZL passports.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost">
            Refresh
          </button>
          <button type="button" className="btn-primary">
            Invite partner
          </button>
        </div>
      </header>

      {/* ── KPIs ───────────────────────────────────────────────────────── */}
      <section
        className="kpi-strip mb-6 max-md:!grid-flow-row max-md:grid-cols-2"
        aria-label="Partner summary"
      >
        <Kpi
          label="Active partners"
          value={String(activePartners.length)}
          meta={`of ${PARTNERS.length} in the registry`}
        />
        <Kpi
          label="Average data coverage"
          value={String(avgCoverage)}
          unit="%"
          meta="Across active partners"
        />
        <Kpi
          label="Open data gaps"
          value={String(openGaps)}
          meta={openGaps > 0 ? 'Active partners below 100% coverage' : 'Every active partner complete'}
          tone={openGaps > 0 ? 'warn' : 'good'}
        />
        <Kpi
          label="Passports covered"
          value={String(totalPassports)}
          meta="Summed across active partners"
        />
      </section>

      {/* ── Partner table ──────────────────────────────────────────────── */}
      <section className="panel" aria-labelledby="sc-partners">
        <div className="panel-head !items-center max-md:flex-col max-md:!items-start">
          <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Partner type">
            {TYPES.map((t) => (
              <Link
                key={t}
                href={typeHref(t) as Route}
                className="seg-item"
                aria-current={filterType === t ? 'page' : undefined}
              >
                {t === 'All' ? 'All' : `${t}s`}
                <span className="seg-count">
                  {t === 'All' ? PARTNERS.length : PARTNERS.filter((p) => p.type === t).length}
                </span>
              </Link>
            ))}
          </div>
          <form action="/console/supply-chain" method="get" className="relative w-full md:w-72">
            {filterType !== 'All' ? <input type="hidden" name="type" value={filterType} /> : null}
            <label htmlFor="sc-q" className="sr-only">
              Search partners
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-faint)]"
              aria-hidden
            />
            <input
              id="sc-q"
              name="q"
              type="search"
              defaultValue={params.q ?? ''}
              placeholder="Search name, domain or tag"
              className="h-[34px] w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-8 pr-3 text-[13px] text-[var(--fg-default)] outline-none transition-colors placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
            />
          </form>
        </div>
        <h2 id="sc-partners" className="sr-only">
          Partners
        </h2>

        <div className="overflow-x-auto">
          <table className="data-table min-w-[860px]">
            <thead>
              <tr>
                <th>Partner</th>
                <th>Type</th>
                <th>Status</th>
                <th className="w-[200px]">Data coverage</th>
                <th className="!text-right">Passports</th>
                <th className="!text-right">Updated</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="!h-28 text-center !text-[var(--fg-subtle)]">
                    No partners match{query ? ` “${params.q ?? ''}”` : ' this filter'}.{' '}
                    <Link href="/console/supply-chain" className="text-[var(--color-accent)] hover:underline">
                      Clear filters
                    </Link>
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-[420px]">
                      <p className="truncate font-medium text-[var(--fg-default)]">{p.name}</p>
                      <p className="truncate text-[12px] text-[var(--fg-subtle)]" title={p.tags.join(' · ')}>
                        {p.domain} · {p.tags.join(' · ')}
                      </p>
                    </td>
                    <td className="whitespace-nowrap">{p.type}</td>
                    <td>
                      <StatusChip status={p.status} />
                    </td>
                    <td>
                      <Coverage partner={p} />
                    </td>
                    <td className="tabular text-right">
                      {p.passportsCovered > 0 ? (
                        <span className="text-[var(--fg-default)]">{p.passportsCovered}</span>
                      ) : (
                        <span className="text-[var(--fg-faint)]">—</span>
                      )}
                    </td>
                    <td className="tabular whitespace-nowrap text-right !text-[var(--fg-subtle)]">
                      {formatDate(p.lastUpdated)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

/* ── Building blocks ──────────────────────────────────────────────────── */

function Kpi({
  label,
  value,
  unit,
  meta,
  tone,
}: {
  label: string
  value: string
  unit?: string
  meta?: string
  tone?: 'good' | 'warn'
}) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? (
        <p
          className={`kpi-meta ${
            tone === 'good'
              ? '!text-[var(--status-success-fg)]'
              : tone === 'warn'
                ? '!text-[var(--status-warn-fg)]'
                : ''
          }`}
        >
          {meta}
        </p>
      ) : null}
    </div>
  )
}

function StatusChip({ status }: { status: Partner['status'] }) {
  const map = {
    active: { label: 'Active', cls: 'chip-success' },
    configuring: { label: 'Configuring', cls: 'chip-warn' },
    pending: { label: 'Pending', cls: 'chip-neutral' },
  } as const
  const s = map[status]
  return <span className={`chip ${s.cls}`}>{s.label}</span>
}

function Coverage({ partner: p }: { partner: Partner }) {
  if (p.status !== 'active' && p.coverage === 0) {
    return <span className="text-[12px] text-[var(--fg-subtle)]">Not connected</span>
  }
  const color =
    p.coverage === 100
      ? 'var(--color-accent)'
      : p.coverage > 50
        ? 'var(--color-trail-amber)'
        : 'var(--status-danger-fg)'
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--obsidian-3)]"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p.coverage}
        aria-label={`${p.name} data coverage`}
      >
        <div className="h-full rounded-full" style={{ width: `${p.coverage}%`, background: color }} />
      </div>
      <span className="tabular w-9 text-right text-[12px] text-[var(--fg-default)]">{p.coverage}%</span>
    </div>
  )
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.valueOf())) return iso
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
