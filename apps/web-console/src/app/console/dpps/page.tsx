import Link from 'next/link'
import { Download, ExternalLink, FileJson, Plus, Search } from 'lucide-react'

import { listDpps, type DppRow } from '@/lib/api'
import { exportUrl, viewerUrl } from '@/lib/viewer'

const PAGE_SIZE = 50

type BadgeTone = 'success' | 'warn' | 'neutral' | 'danger'

const STATE_DEFINITIONS: { key: string; label: string; tone: BadgeTone }[] = [
  { key: 'published', label: 'Published', tone: 'success' },
  { key: 'pending', label: 'Pending', tone: 'warn' },
  { key: 'review', label: 'In review', tone: 'warn' },
  { key: 'draft', label: 'Draft', tone: 'neutral' },
  { key: 'revoked', label: 'Revoked', tone: 'danger' },
  { key: 'recalled', label: 'Recalled', tone: 'danger' },
]


interface PageProps {
  searchParams: Promise<{
    state?: string
    q?: string
    product?: string
    page?: string
  }>
}

export const revalidate = 30

export default async function DppsPage({ searchParams }: PageProps) {
  const [params, list] = await Promise.all([searchParams, listDpps({ limit: 500 })])
  const page = Math.max(0, parseInt(params.page ?? '0', 10) || 0)
  const stateFilter = params.state ?? ''
  const productFilter = params.product ?? ''
  const rawQuery = (params.q ?? '').trim()
  const query = rawQuery.toLowerCase()

  // Search + product narrow the set first; status tabs count within that set
  // so the numbers on the tabs always match what clicking them shows.
  let scoped = list.items
  if (productFilter) scoped = scoped.filter((d) => d.brand === productFilter)
  if (query) {
    scoped = scoped.filter(
      (d) =>
        d.upi.toLowerCase().includes(query) ||
        d.brand.toLowerCase().includes(query) ||
        d.alloy.toLowerCase().includes(query) ||
        d.form.toLowerCase().includes(query),
    )
  }
  const filtered = stateFilter ? scoped.filter((d) => d.state === stateFilter) : scoped
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const stateCounts = countBy(scoped, (d) => d.state)
  const stateTabs = STATE_DEFINITIONS.filter(
    (s) => (stateCounts.get(s.key) ?? 0) > 0 || s.key === stateFilter,
  )
  const productCounts = [...countBy(list.items, (d) => d.brand).entries()].sort(
    (a, b) => b[1] - a[1],
  )

  const baseQuery: Record<string, string> = {
    ...(rawQuery ? { q: rawQuery } : {}),
    ...(productFilter ? { product: productFilter } : {}),
  }
  const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(filtered))}`
  const filtersActive = Boolean(stateFilter || productFilter || rawQuery)

  return (
    <div className="page">
      <style>{LIST_CSS}</style>

      <header className="pl-head">
        <div>
          <h1 className="page-title">Passports</h1>
          <p className="page-lede">
            {list.total.toLocaleString()} batch passport{list.total === 1 ? '' : 's'} across{' '}
            {productCounts.length} product line{productCounts.length === 1 ? '' : 's'}. Each row is
            one cast, signed and issued under Hindustan Zinc&rsquo;s business partner number.
          </p>
        </div>
        <div className="pl-head-actions">
          <a href={csvHref} download="hzl-passports.csv" className="btn-ghost">
            <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
          </a>
          <Link href="/console/create-passport/new" className="btn-primary">
            <Plus className="h-3.5 w-3.5" aria-hidden /> Create passport
          </Link>
        </div>
      </header>

      <section className="panel pl-card" aria-label="Passport list">
        <div className="pl-toolbar">
          <nav className="seg" aria-label="Filter by status">
            <Link
              href={{ pathname: '/console/dpps', query: baseQuery }}
              className="seg-item"
              aria-current={!stateFilter ? 'page' : undefined}
            >
              All <span className="seg-count">{scoped.length}</span>
            </Link>
            {stateTabs.map((s) => (
              <Link
                key={s.key}
                href={{ pathname: '/console/dpps', query: { ...baseQuery, state: s.key } }}
                className="seg-item"
                aria-current={stateFilter === s.key ? 'page' : undefined}
              >
                {s.label} <span className="seg-count">{stateCounts.get(s.key) ?? 0}</span>
              </Link>
            ))}
          </nav>

          <form action="/console/dpps" method="get" className="pl-search" role="search">
            {stateFilter && <input type="hidden" name="state" value={stateFilter} />}
            <label className="pl-select">
              <span className="sr-only">Product line</span>
              <select name="product" defaultValue={productFilter}>
                <option value="">All products</option>
                {productCounts.map(([brand, n]) => (
                  <option key={brand} value={brand}>
                    {brandLabel(brand)} ({n})
                  </option>
                ))}
              </select>
            </label>
            <label className="pl-input">
              <Search className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">Search passports</span>
              <input
                type="search"
                name="q"
                defaultValue={rawQuery}
                placeholder="Search UPI, product or grade"
              />
            </label>
            <button type="submit" className="btn-ghost pl-apply">
              Apply
            </button>
          </form>
        </div>

        <div className="pl-tablewrap">
          <table className="data-table pl-table">
            <thead>
              <tr>
                <th scope="col">Passport</th>
                <th scope="col" className="pl-hide-sm">
                  Form
                </th>
                <th scope="col" className="pl-num pl-hide-sm">
                  Carbon footprint
                </th>
                <th scope="col" className="pl-num pl-hide-sm">
                  Recycled
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="pl-hide-sm">
                  Issued
                </th>
                <th scope="col" className="pl-num pl-hide-sm">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {paged.map((dpp) => (
                <PassportRow key={dpp.upi} dpp={dpp} />
              ))}
            </tbody>
          </table>

          {paged.length === 0 && (
            <div className="pl-empty">
              <p className="pl-empty-title">
                {list.total === 0 ? 'No passports issued yet' : 'No passports match these filters'}
              </p>
              <p className="pl-empty-body">
                {list.total === 0
                  ? 'Passports appear here as soon as a cast event is published.'
                  : 'Try a different search term or product line.'}
              </p>
              {filtersActive && (
                <Link href="/console/dpps" className="btn-ghost">
                  Clear filters
                </Link>
              )}
            </div>
          )}
        </div>

        <footer className="pl-foot">
          <span>
            {filtered.length === 0
              ? 'No results'
              : `Showing ${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length.toLocaleString()}`}
          </span>
          {filtered.length > PAGE_SIZE && (
            <div className="pl-pager">
              {page > 0 && (
                <Link
                  href={{
                    pathname: '/console/dpps',
                    query: {
                      ...baseQuery,
                      ...(stateFilter ? { state: stateFilter } : {}),
                      page: String(page - 1),
                    },
                  }}
                  className="btn-ghost"
                >
                  Previous
                </Link>
              )}
              {(page + 1) * PAGE_SIZE < filtered.length && (
                <Link
                  href={{
                    pathname: '/console/dpps',
                    query: {
                      ...baseQuery,
                      ...(stateFilter ? { state: stateFilter } : {}),
                      page: String(page + 1),
                    },
                  }}
                  className="btn-ghost"
                >
                  Next
                </Link>
              )}
            </div>
          )}
        </footer>
      </section>
    </div>
  )
}

// ── Row ──────────────────────────────────────────────────────────────────

function PassportRow({ dpp }: { dpp: DppRow }) {
  const state = stateInfoFor(dpp.state)
  const detailHref = `/console/dpps/${encodeURIComponent(dpp.upi)}`
  const viewerHref = dpp.digitalLinkUrl ?? viewerUrl(dpp.upi)
  const image = productImage(dpp)
  const issued = splitTimestamp(dpp.issuedAt)
  const pcf = dpp.cfpKgCo2ePerTonne / 1000

  return (
    <tr>
      <td>
        <div className="pl-passport">
          <span className="pl-thumb" aria-hidden>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" loading="lazy" />
            ) : (
              <span>{dpp.brand.slice(0, 2)}</span>
            )}
          </span>
          <span className="min-w-0">
            <Link href={{ pathname: detailHref }} className="pl-name">
              {productName(dpp)}
            </Link>
            <span className="pl-upi ident" title={dpp.upi}>
              {displayUpi(dpp.upi)}
            </span>
          </span>
        </div>
      </td>
      <td className="pl-hide-sm">{formLabel(dpp)}</td>
      <td className="pl-num pl-hide-sm">
        {pcf > 0 ? (
          <>
            <span className="pl-value">{pcf.toFixed(2)}</span>
            <span className="pl-unit"> kg CO₂e/kg</span>
          </>
        ) : (
          <span className="pl-faint" title="Not reported on this passport">
            —
          </span>
        )}
      </td>
      <td className="pl-num pl-hide-sm">
        <span className="pl-value">{Math.round(dpp.recycledContentPct)}%</span>
      </td>
      <td>
        <span className={`chip chip-${state.tone}`}>{state.label}</span>
      </td>
      <td className="pl-hide-sm">
        {issued ? (
          <span className="pl-date">
            {issued.date}
            <span className="pl-faint"> · {issued.time}</span>
          </span>
        ) : (
          <span className="pl-faint">Not issued</span>
        )}
      </td>
      <td className="pl-num pl-hide-sm">
        <div className="pl-actions">
          <a
            href={viewerHref}
            target="_blank"
            rel="noreferrer"
            className="pl-action"
            aria-label={`Open ${productName(dpp)} in the public viewer`}
            title="Public viewer"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
          <a
            href={exportUrl(dpp.upi, 'dpp.json')}
            className="pl-action"
            aria-label={`Download ${productName(dpp)} as JSON`}
            title="Download JSON"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </td>
    </tr>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const out = new Map<string, number>()
  for (const item of items) {
    const k = key(item)
    out.set(k, (out.get(k) ?? 0) + 1)
  }
  return out
}

function stateInfoFor(raw: string): { label: string; tone: BadgeTone } {
  const def = STATE_DEFINITIONS.find((s) => s.key === raw)
  if (def) return { label: def.label, tone: def.tone }
  return { label: sentence(raw), tone: 'neutral' }
}

function sentence(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** "Lead-99.99" → "Lead 99.99" (trade names keep their own casing). */
function brandLabel(brand: string): string {
  return brand.replace(/-/g, ' ')
}

/** Trade name + grade without repeating the trade name: EcoZen + EcoZen-SHG → "EcoZen SHG". */
function productName(d: DppRow): string {
  const brand = brandLabel(d.brand)
  const grade = brandLabel(d.alloy)
  if (!grade || grade.toLowerCase() === brand.toLowerCase()) return brand
  if (grade.toLowerCase().startsWith(brand.toLowerCase())) return grade
  return `${brand} ${grade}`
}

/** "ingot_25kg" + 25 → "Ingot · 25 kg"; "jumbo_1t" + 950 → "Jumbo · 950 kg". */
function formLabel(d: DppRow): string {
  const kind = sentence(d.form.split('_')[0] ?? d.form)
  return d.weightKg > 0 ? `${kind} · ${Math.round(d.weightKg).toLocaleString()} kg` : kind
}

/** BPNL/uuid → uuid (the BPNL is the same on every row); GS1 links → path only. */
function displayUpi(upi: string): string {
  const gs1 = upi.match(/^https?:\/\/[^/]+\/(.+)$/)
  if (gs1?.[1]) return gs1[1]
  const parts = upi.split('/')
  return parts.length === 2 && parts[0]?.startsWith('BPNL') ? (parts[1] ?? upi) : upi
}

/** Product photography shipped in /public/products, keyed on the product line. */
function productImage(d: DppRow): string | null {
  const key = `${d.brand} ${d.alloy}`.toLowerCase()
  if (key.includes('ecozen')) return '/products/ecozen.jpg'
  if (key.includes('cgg')) return '/products/zinc-cgg.jpg'
  if (key.includes('lead') || key.includes('pb-')) return '/products/lead.jpg'
  if (key.includes('silver')) return '/products/silver.jpg'
  return null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function splitTimestamp(iso: string | null): { date: string; time: string } | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return {
    date: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
    time: `${d.toISOString().slice(11, 16)} UTC`,
  }
}

function toCsv(rows: DppRow[]): string {
  const header = [
    'upi',
    'product',
    'form',
    'unit_mass_kg',
    'pcf_kg_co2e_per_kg',
    'recycled_content_pct',
    'state',
    'issued_at',
  ]
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const lines = rows.map((d) =>
    [
      d.upi,
      productName(d),
      d.form,
      String(d.weightKg),
      d.cfpKgCo2ePerTonne > 0 ? (d.cfpKgCo2ePerTonne / 1000).toFixed(3) : '',
      String(d.recycledContentPct),
      d.state,
      d.issuedAt ?? '',
    ]
      .map(esc)
      .join(','),
  )
  return [header.join(','), ...lines].join('\n')
}

const LIST_CSS = `
.pl-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.pl-head .page-lede { max-width: 620px; }
.pl-head-actions { display: flex; gap: 8px; }

.pl-card { padding: 0; overflow: hidden; }
.pl-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border-bottom: 1px solid var(--surface-border);
}
.pl-toolbar .seg { max-width: 100%; overflow-x: auto; }
.pl-search { display: flex; gap: 8px; flex-wrap: wrap; }
.pl-select select,
.pl-input {
  height: 34px;
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  font-size: var(--text-sm);
  color: var(--fg-default);
}
.pl-select select { padding: 0 28px 0 10px; }
.pl-input {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  min-width: 240px;
  color: var(--fg-faint);
}
.pl-input input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--fg-default);
}
.pl-input:focus-within,
.pl-select select:focus-visible {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 18%, transparent);
  outline: 0;
}
.pl-apply { height: 34px; }

.pl-tablewrap { overflow-x: auto; }
.pl-table { min-width: 760px; }
.pl-table th:first-child, .pl-table td:first-child { padding-left: 18px; }
.pl-table th:last-child, .pl-table td:last-child { padding-right: 14px; }
.pl-num { text-align: right !important; white-space: nowrap; }

.pl-passport { display: flex; align-items: center; gap: 12px; min-width: 0; }
.pl-thumb {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface-recessed);
  border: 1px solid var(--surface-divider);
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--fg-subtle);
}
.pl-thumb img { width: 100%; height: 100%; object-fit: cover; }
.pl-name {
  display: block;
  font-weight: 550;
  color: var(--fg-default);
  white-space: nowrap;
}
.pl-name:hover { color: var(--color-accent); text-decoration: underline; text-underline-offset: 3px; }
.pl-upi {
  display: block;
  margin-top: 1px;
  font-size: 11.5px;
  color: var(--fg-subtle);
  white-space: nowrap;
}
.pl-value { font-variant-numeric: tabular-nums; color: var(--fg-default); font-weight: 500; }
.pl-unit { font-size: var(--text-xs); color: var(--fg-subtle); }
.pl-faint { color: var(--fg-subtle); }
.pl-date { white-space: nowrap; font-variant-numeric: tabular-nums; }

.pl-actions { display: inline-flex; gap: 2px; }
.pl-action {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--fg-subtle);
}
.pl-action:hover { background: var(--surface-hover); color: var(--fg-default); }

.pl-empty {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 56px 24px;
  text-align: center;
}
.pl-empty-title { font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.pl-empty-body { font-size: var(--text-sm); color: var(--fg-subtle); margin-bottom: 8px; }

.pl-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  border-top: 1px solid var(--surface-divider);
  font-size: var(--text-xs);
  color: var(--fg-subtle);
  font-variant-numeric: tabular-nums;
}
.pl-pager { display: flex; gap: 6px; }

@media (max-width: 720px) {
  .pl-hide-sm { display: none; }
  .pl-table { min-width: 0; }
  .pl-table th, .pl-table td { padding-left: 10px; padding-right: 10px; }
  .pl-unit { display: none; }
  .pl-name { white-space: normal; }
  .pl-upi { max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
  .pl-thumb { width: 28px; height: 28px; }
  .pl-search { width: 100%; display: grid; grid-template-columns: 1fr auto; }
  .pl-select { grid-column: 1 / -1; }
  .pl-select select { width: 100%; }
  .pl-input { min-width: 0; }
  .pl-head-actions { width: 100%; }
}
`
