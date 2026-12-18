import { ArrowUpRight, Search } from 'lucide-react'

import {
  FIELD_CLS,
  PageHeader,
  Panel,
  TableEmpty,
  TableScroll,
} from '@/components/portal/PageParts'
import { listCustomerDpps } from '@/lib/customer-api'

interface SearchProps {
  searchParams: Promise<{ q?: string; brand?: string }>
}

// Values match the `brand` field the API stores on each passport.
const BRAND_OPTIONS = [
  { value: 'EcoZen', label: 'EcoZen SHG 99.995' },
  { value: 'CGG', label: 'CGG Jumbo' },
  { value: 'Lead-99.99', label: 'Refined Lead 99.99' },
]

export default async function SearchPage({ searchParams }: SearchProps) {
  const params = await searchParams
  const list = await listCustomerDpps({ limit: 200, brand: params.brand })

  const q = (params.q ?? '').trim().toLowerCase()
  const filtered = q
    ? list.items.filter(
        (r) =>
          r.upi.toLowerCase().includes(q) ||
          r.brand.toLowerCase().includes(q) ||
          r.alloy.toLowerCase().includes(q),
      )
    : list.items
  const isFiltered = Boolean(q || params.brand)

  return (
    <div className="page">
      <PageHeader
        title="Find a passport"
        lede="Search the passports you've received by UPI, brand or grade."
      />

      <form
        className="mb-4 flex flex-wrap items-center gap-2"
        action="/portal/search"
        role="search"
      >
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-faint)]" />
          <input
            name="q"
            defaultValue={params.q}
            placeholder="UPI, brand, grade…"
            aria-label="Search passports"
            className={`${FIELD_CLS} !pl-9`}
          />
        </div>
        <select
          name="brand"
          defaultValue={params.brand ?? ''}
          aria-label="Brand"
          className={`${FIELD_CLS} !w-auto min-w-[180px]`}
        >
          <option value="">All brands</option>
          {BRAND_OPTIONS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary">
          Search
        </button>
      </form>

      <Panel
        title="Results"
        sub={`${filtered.length} ${filtered.length === 1 ? 'passport' : 'passports'}${q ? ` matching “${params.q?.trim()}”` : ''}`}
        flush
      >
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>UPI</th>
                <th>Brand</th>
                <th>Grade</th>
                <th>Form</th>
                <th className="!text-right">Mass (kg)</th>
                <th className="!text-right">CFP (kg CO₂e/kg)</th>
                <th>Issued</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <TableEmpty
                  colSpan={8}
                  title={isFiltered ? 'No passports match' : 'No passports received yet'}
                  hint={
                    isFiltered
                      ? 'Try a shorter query or clear the brand filter.'
                      : 'Passports Hindustan Zinc sends you will be searchable here.'
                  }
                />
              )}
              {filtered.map((r) => (
                <tr key={r.upi}>
                  <td>
                    <span className="ident block max-w-[300px] truncate" title={r.upi}>
                      {r.upi}
                    </span>
                  </td>
                  <td className="whitespace-nowrap !text-[var(--fg-default)]">{r.brand}</td>
                  <td className="whitespace-nowrap">{r.alloy}</td>
                  <td className="whitespace-nowrap capitalize">{r.form.replace(/_/g, ' ')}</td>
                  <td className="tabular text-right">{Math.round(r.weightKg).toLocaleString()}</td>
                  <td className="tabular text-right">{(r.cfpKgCo2ePerTonne / 1000).toFixed(2)}</td>
                  <td className="tabular whitespace-nowrap">{r.issuedAt?.slice(0, 10) ?? '—'}</td>
                  <td className="text-right">
                    {r.digitalLinkUrl && (
                      <a
                        href={r.digitalLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[var(--color-accent)] hover:underline"
                      >
                        View <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </div>
  )
}
