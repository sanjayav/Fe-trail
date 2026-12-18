import Link from 'next/link'
import { ArrowRight, FileText, Plus } from 'lucide-react'

import { listDrafts } from '@/lib/draft-api'
import { listProductPortfolio } from '@/lib/product-api'
import type { ProductSummary } from '@/lib/product-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function isFeatured(p: ProductSummary): boolean {
  const featured = (p.details as Record<string, unknown>)?.featured
  return featured === true
}

export default async function CreatePassportLandingPage() {
  const [drafts, portfolio] = await Promise.all([listDrafts(), listProductPortfolio()])
  const featured = (portfolio?.products ?? []).filter(isFeatured)
  const lockedCount = featured.filter((p) => p.dppConfigs.some((c) => c.state === 'locked')).length

  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Create passport</h1>
          <p className="page-lede">
            Author a passport for one cast of a Hindustan Zinc product in five steps: product,
            production chain, DPP version, parameter roster and cast identity.
          </p>
        </div>
        <Link href="/console/create-passport/new" className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          New passport
        </Link>
      </header>

      <section className="panel mb-6 overflow-hidden">
        <header className="panel-head">
          <div>
            <p className="panel-title">HZL portfolio</p>
            <p className="panel-sub">Featured products and their locked DPP versions</p>
          </div>
          <span className="tabular text-[12px] text-[var(--fg-subtle)]">
            {lockedCount} of {featured.length} ready
          </span>
        </header>

        {featured.length === 0 ? (
          <p className="px-[18px] py-10 text-center text-[13px] text-[var(--fg-subtle)]">
            No featured products yet. Lock a product and DPP version in{' '}
            <Link href="/console/onboarding" className="font-medium text-[var(--color-accent)] hover:underline">
              Onboarding
            </Link>{' '}
            to start authoring.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-px bg-[var(--surface-divider)] md:grid-cols-3">
            {featured.map((p) => {
              const locked = p.dppConfigs.filter((c) => c.state === 'locked')
              return (
                <li key={p.id} className="flex flex-col gap-1 bg-[var(--surface-raised)] px-[18px] py-4">
                  <span className="text-[12px] font-medium text-[var(--fg-subtle)]">{p.brand}</span>
                  <p className="text-[13px] font-semibold leading-snug text-[var(--fg-default)]">
                    {p.name}
                  </p>
                  <p className="text-[12px] text-[var(--fg-subtle)]">{p.alloyFamily}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {locked.length === 0 ? (
                      <span className="chip chip-neutral">No locked version</span>
                    ) : (
                      locked.map((c) => (
                        <span key={c.version} className="chip chip-success">
                          DPP v{c.version}
                        </span>
                      ))
                    )}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <p className="panel-title">Drafts</p>
            <p className="panel-sub">
              {drafts.length === 0
                ? 'Nothing in progress'
                : `${drafts.length} draft${drafts.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </header>

        {drafts.length === 0 ? (
          <div className="px-[18px] py-12 text-center">
            <FileText className="mx-auto h-5 w-5 text-[var(--fg-faint)]" />
            <p className="mt-2 text-[13px] font-medium text-[var(--fg-default)]">No drafts yet</p>
            <p className="mt-1 text-[12px] text-[var(--fg-subtle)]">
              Start a new passport to create the first draft.
            </p>
            <Link href="/console/create-passport/new" className="btn-ghost mt-4">
              <Plus className="h-3.5 w-3.5" />
              New passport
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Cast</th>
                  <th>DPP</th>
                  <th>Created by</th>
                  <th>Updated</th>
                  <th>State</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {drafts.map((d) => (
                  <tr key={d.id} className="group">
                    <td className="max-w-[360px]">
                      <Link
                        href={`/console/create-passport/${d.id}`}
                        className="block truncate font-medium text-[var(--fg-default)] hover:text-[var(--color-accent)]"
                      >
                        {d.productName ?? '—'}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="ident">{d.castNumber}</span>
                    </td>
                    <td className="tabular whitespace-nowrap">{d.dppVersion}</td>
                    <td className="max-w-[240px] truncate">{d.createdBy}</td>
                    <td className="tabular whitespace-nowrap">{fmt(d.updatedAt)}</td>
                    <td>
                      <DraftStateBadge state={d.state} />
                    </td>
                    <td className="w-10 text-right">
                      <Link
                        href={`/console/create-passport/${d.id}`}
                        aria-label={`Open draft ${d.castNumber}`}
                        className="inline-grid h-7 w-7 place-items-center rounded-[var(--radius-md)] text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg-default)]"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function DraftStateBadge({ state }: { state: string }) {
  const map: Record<string, { cls: string; label: string }> = {
    entry: { cls: 'chip-info', label: 'Entry' },
    disclosure: { cls: 'chip-warn', label: 'Disclosure' },
    published: { cls: 'chip-success', label: 'Published' },
    archived: { cls: 'chip-neutral', label: 'Archived' },
  }
  const { cls, label } = map[state] ?? { cls: 'chip-neutral', label: state }
  return <span className={`chip ${cls}`}>{label}</span>
}

function fmt(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}
