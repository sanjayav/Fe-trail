import type { Route } from 'next'
import Link from 'next/link'
import { ArrowUpRight, Search } from 'lucide-react'

import { listDpps } from '@/lib/api'

export const revalidate = 30

const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'chip-success' },
  pending: { label: 'Pending', cls: 'chip-warn' },
  revoked: { label: 'Revoked', cls: 'chip-danger' },
}

interface PageProps {
  searchParams: Promise<{ q?: string }>
}

export default async function EuRegistryPage({ searchParams }: PageProps) {
  const [list, params] = await Promise.all([listDpps({ limit: 500 }), searchParams])
  const query = (params.q ?? '').trim().toLowerCase()

  // Simulate registry entries from DPPs
  const registryEntries = list.items
    .filter((dpp) => dpp.state === 'published')
    .map((dpp, idx) => ({
      registryId: `REG-${(idx + 1).toString().padStart(4, '0')}`,
      upi: dpp.upi,
      product: dpp.tradeName || dpp.gradeCode || dpp.brand || '—',
      reoId: 'EORI-IN-HZL-001',
      liveUrl: `/dpp/${dpp.upi}`,
      registeredAt: dpp.issuedAt?.slice(0, 10) ?? '—',
      status: 'active' as const,
    }))

  const shown = query
    ? registryEntries.filter((e) =>
        [e.registryId, e.upi, e.product].some((v) => v.toLowerCase().includes(query)),
      )
    : registryEntries

  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title">EU registry</h1>
          <p className="page-lede">
            Published passports registered against the EU digital product passport registry ·{' '}
            {registryEntries.length} registered. Registry IDs are assigned locally from published
            passports.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost">
            Refresh
          </button>
          <button type="button" className="btn-primary">
            Register passport
          </button>
        </div>
      </header>

      <section className="panel" aria-labelledby="eu-reg">
        <div className="panel-head !items-center max-md:flex-col max-md:!items-start">
          <div>
            <h2 id="eu-reg" className="panel-title">
              Registered passports
            </h2>
            <p className="panel-sub">
              {query
                ? `${shown.length} of ${registryEntries.length} match`
                : `${registryEntries.length} entr${registryEntries.length === 1 ? 'y' : 'ies'}`}
            </p>
          </div>
          <form action="/console/eu-registry" method="get" className="relative w-full md:w-72">
            <label htmlFor="eu-q" className="sr-only">
              Search registry
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-faint)]"
              aria-hidden
            />
            <input
              id="eu-q"
              name="q"
              type="search"
              defaultValue={params.q ?? ''}
              placeholder="Search registry ID, UPI or product"
              className="h-[34px] w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-8 pr-3 text-[13px] text-[var(--fg-default)] outline-none transition-colors placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
            />
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead>
              <tr>
                <th>Registry ID</th>
                <th>Product</th>
                <th>UPI</th>
                <th>REO ID</th>
                <th>Registered</th>
                <th>Status</th>
                <th className="!text-right">Public viewer</th>
              </tr>
            </thead>
            <tbody>
              {registryEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!h-32 text-center !text-[var(--fg-subtle)]">
                    No passports registered in the EU registry yet.{' '}
                    <Link href="/console/dpps" className="text-[var(--color-accent)] hover:underline">
                      Publish a passport first
                    </Link>
                    .
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!h-28 text-center !text-[var(--fg-subtle)]">
                    No entries match “{params.q}”.{' '}
                    <Link href="/console/eu-registry" className="text-[var(--color-accent)] hover:underline">
                      Clear search
                    </Link>
                  </td>
                </tr>
              ) : (
                shown.map((entry) => {
                  const chip = STATUS_CHIP[entry.status] ?? { label: entry.status, cls: 'chip-neutral' }
                  return (
                    <tr key={entry.registryId}>
                      <td className="whitespace-nowrap">
                        <span className="ident !text-[var(--fg-default)]">{entry.registryId}</span>
                      </td>
                      <td className="whitespace-nowrap !text-[var(--fg-default)]">{entry.product}</td>
                      <td className="max-w-[300px]">
                        <Link
                          href={`/console/dpps/${encodeURIComponent(entry.upi)}` as Route}
                          className="block truncate font-mono text-[12px] text-[var(--color-accent)] hover:underline"
                          title={entry.upi}
                        >
                          {entry.upi}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="ident">{entry.reoId}</span>
                      </td>
                      <td className="tabular whitespace-nowrap">{entry.registeredAt}</td>
                      <td>
                        <span className={`chip ${chip.cls}`}>{chip.label}</span>
                      </td>
                      <td className="text-right">
                        <a
                          href={entry.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--fg-muted)] hover:text-[var(--color-accent)]"
                        >
                          Open
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
