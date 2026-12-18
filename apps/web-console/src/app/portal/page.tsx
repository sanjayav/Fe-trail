import type { Route } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  Beaker,
  ChevronRight,
  FileDown,
  Globe,
  Info,
  Leaf,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'

import { Kpi, KpiStrip, PageHeader, Panel } from '@/components/portal/PageParts'
import { currentUser } from '@/lib/auth'
import {
  fetchCarbonAggregate,
  fetchComplianceSummary,
  fetchRecycledAggregate,
  listCustomerDpps,
} from '@/lib/customer-api'

interface Workspace {
  href: string
  title: string
  description: string
  metric?: string
  icon: React.ComponentType<{ className?: string }>
}

/**
 * Customer portal landing. KPIs up top, then one divided list that routes
 * the procurement officer into each workspace with its headline figure —
 * so "what changed since last week" is a single glance, not five cards.
 */
export default async function PortalLanding() {
  const user = await currentUser()

  const [list, compliance, carbon, recycled] = await Promise.all([
    listCustomerDpps({ limit: 1 }),
    fetchComplianceSummary(),
    fetchCarbonAggregate(),
    fetchRecycledAggregate(),
  ])

  const totalCfp = carbon.items.reduce((s, i) => s + i.embodiedTonnesCo2e, 0) || 0
  const carbonCount = carbon.items.reduce((s, i) => s + i.count, 0)
  const avgCfp = carbonCount
    ? carbon.items.reduce((s, i) => s + i.avgCfpKgCo2ePerTonne * i.count, 0) / carbonCount
    : null
  const fullyCompliantPct = compliance.items.length
    ? Math.round(compliance.items.reduce((s, i) => s + i.coveragePct, 0) / compliance.items.length)
    : 0
  const received = list.total
  const firstName = user.displayName.split(' ')[0]

  const workspaces: Workspace[] = [
    {
      href: '/portal/scorecard',
      title: 'Supplier scorecard',
      description: 'Carbon and recycled content against your procurement targets',
      icon: TrendingUp,
    },
    {
      href: '/portal/compliance',
      title: 'Compliance',
      description: `Coverage across ${compliance.items.length} regulations and certifications`,
      metric: compliance.items.length ? `${fullyCompliantPct}% covered` : undefined,
      icon: ShieldCheck,
    },
    {
      href: '/portal/carbon',
      title: 'Carbon footprint',
      description: 'Cradle-to-gate PCF per brand, ready for Scope 3 reporting',
      metric: avgCfp !== null ? `${Math.round(avgCfp).toLocaleString()} kg CO₂e/t avg` : undefined,
      icon: BarChart3,
    },
    {
      href: '/portal/recycled',
      title: 'Recycled content',
      description: `Mass-weighted secondary content across ${recycled.items.length} brand${recycled.items.length === 1 ? '' : 's'}`,
      metric: recycled.items.length ? `${recycled.weightedAvgRecycledPct.toFixed(1)}%` : undefined,
      icon: Leaf,
    },
    {
      href: '/portal/chemistry',
      title: 'Chemistry & MTC',
      description: 'Grade, form and mill test certificate per passport (IS 209 / IS 27)',
      icon: Beaker,
    },
    {
      href: '/portal/cbam',
      title: 'CBAM declaration',
      description: 'Quarterly embedded emissions by CN code for the EU registry',
      icon: Globe,
    },
    {
      href: '/portal/exports',
      title: 'Audit exports',
      description: 'Signed ZIP bundle of passports, envelopes and audit slice',
      metric: `${received.toLocaleString()} available`,
      icon: FileDown,
    },
  ]

  return (
    <div className="page">
      <PageHeader
        title="Overview"
        lede={`Welcome back, ${firstName}. Zinc and lead passports from Hindustan Zinc, verified and ready to export.`}
        actions={
          <Link href={'/portal/search' as Route} className="btn-ghost">
            <Search className="h-3.5 w-3.5" />
            Find a passport
          </Link>
        }
      />

      {received === 0 ? (
        <div className="mb-6 flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-4 py-3 text-[13px] text-[var(--fg-muted)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
          <p>
            <span className="font-medium text-[var(--fg-default)]">No passports received yet.</span>{' '}
            Carbon, recycled content and compliance figures below cover all Hindustan Zinc
            passports on the platform until your first shipment arrives.
          </p>
        </div>
      ) : null}

      <KpiStrip label="Portfolio KPIs">
        <Kpi
          label="Passports received"
          value={received.toLocaleString()}
          meta={received === 0 ? 'None yet' : 'From Hindustan Zinc'}
        />
        <Kpi
          label="Embodied CO₂e"
          value={Math.round(totalCfp).toLocaleString()}
          unit="t"
          meta={carbonCount ? `Across ${carbonCount.toLocaleString()} passports` : 'No data yet'}
        />
        <Kpi
          label="Recycled content"
          value={recycled.weightedAvgRecycledPct.toFixed(1)}
          unit="%"
          meta="Weighted by mass"
        />
        <Kpi
          label="Compliance coverage"
          value={compliance.items.length ? String(fullyCompliantPct) : '—'}
          unit={compliance.items.length ? '%' : undefined}
          meta={`${compliance.items.length} programmes tracked`}
        />
      </KpiStrip>

      <Panel title="Workspaces" sub="Everything you can do with the passports you receive" flush>
        <ul className="divide-y divide-[var(--surface-divider)]">
          {workspaces.map((w) => (
            <li key={w.href}>
              <Link
                href={w.href as Route}
                className="group flex items-center gap-4 px-[18px] py-3.5 transition-colors hover:bg-[var(--surface-hover)]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--surface-divider)] bg-[var(--surface-page)] text-[var(--fg-muted)]">
                  <w.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-medium text-[var(--fg-default)]">
                    {w.title}
                  </span>
                  <span className="block truncate text-[12.5px] text-[var(--fg-subtle)]">
                    {w.description}
                  </span>
                </span>
                {w.metric ? (
                  <span className="tabular hidden shrink-0 text-[13px] font-medium text-[var(--fg-default)] sm:inline">
                    {w.metric}
                  </span>
                ) : null}
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--fg-faint)] group-hover:text-[var(--fg-muted)]" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>

      <p className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-[var(--fg-subtle)]">
        Want new passports pushed to your ERP?
        <Link
          href={'/portal/webhooks' as Route}
          className="inline-flex items-center gap-1 font-medium text-[var(--color-accent)] hover:underline"
        >
          Set up a webhook <ArrowRight className="h-3 w-3" />
        </Link>
      </p>
    </div>
  )
}
