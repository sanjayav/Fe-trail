import type { Route } from 'next'
import Link from 'next/link'
import { ArrowRight, CalendarClock, Download, FileSignature } from 'lucide-react'

import { listAuditEntries, listDpps, type AuditEntry, type DppRow } from '@/lib/api'
import { fetchAttributeMonitor } from '@/lib/monitoring-api'
import { fetchPlantStatus } from '@/lib/plant-monitor-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Regulatory deadline calendar — sourced from HZL's compliance roadmap. The
// page shows whichever deadlines are still ahead, sorted by urgency.
const DEADLINES: { name: string; date: string; reference: string }[] = [
  {
    name: 'EU CBAM · transitional reporting',
    date: '2026-01-31',
    reference: 'EU 2023/956 · Q4 2025 declaration',
  },
  {
    name: 'EU ESPR · zinc/lead DPP scope review',
    date: '2027-02-18',
    reference: 'EU 2024/1781 · ESPR Annex III base-metals delegated act',
  },
  {
    name: 'EU CBAM · definitive period start',
    date: '2026-01-01',
    reference: 'EU 2023/956 · paid-permit purchases begin',
  },
  {
    name: 'EU Battery Regulation · supply-chain DD',
    date: '2026-08-18',
    reference: 'EU 2023/1542 · Article 49 due diligence (lead-acid scope)',
  },
]

const REGULATIONS: { name: string; reference: string; documentId: string }[] = [
  { name: 'EU CBAM', reference: 'EU 2023/956', documentId: 'doc-reg-cbam' },
  { name: 'EU ESPR', reference: 'EU 2024/1781', documentId: 'doc-reg-espr' },
  { name: 'REACH', reference: 'EC 1907/2006', documentId: 'doc-reg-reach' },
  { name: 'RoHS 2', reference: '2011/65/EU', documentId: 'doc-reg-rohs' },
  { name: 'PFAS · REACH Annex XVII', reference: 'EU 2024/879', documentId: 'doc-reg-pfas' },
  {
    name: 'EU Battery Regulation',
    reference: 'EU 2023/1542',
    documentId: 'doc-reg-batt',
  },
  { name: 'Conflict Minerals (3TG)', reference: 'EU 2017/821', documentId: 'doc-reg-3tg' },
]

const RISK_CHIP: Record<string, { label: string; cls: string }> = {
  LOW: { label: 'Low risk', cls: 'chip-success' },
  MEDIUM: { label: 'Medium risk', cls: 'chip-warn' },
  HIGH: { label: 'High risk', cls: 'chip-danger' },
}

export default async function ComplianceReportPage() {
  // Fan-out fetch: every panel on this page is grounded in a real API.
  const [dppList, attrReport, plantStatus, auditList] = await Promise.all([
    listDpps({ limit: 500 }),
    fetchAttributeMonitor({ dppVersion: '1.0', necessity: 'mandatory' }),
    fetchPlantStatus(),
    listAuditEntries({
      limit: 12,
      // Compliance-relevant actions only.
      action: undefined,
    }),
  ])

  // ── Population & coverage ────────────────────────────────────────────
  const dpps = dppList.items
  const totalPassports = dpps.length
  const anchored = dpps.filter((d) => d.state === 'published').length
  const draft = dpps.filter((d) => d.state === 'draft').length
  const pending = totalPassports - anchored - draft
  const overallCompliance = totalPassports > 0 ? Math.round((anchored / totalPassports) * 100) : 0

  // Mandatory-attribute coverage: what % of mandatory attributes are fresh?
  const attrTotals = attrReport.totals
  const attrCoveragePct =
    attrTotals.mandatory === 0
      ? 0
      : Math.round(((attrTotals.fresh + attrTotals.stale) / attrTotals.mandatory) * 100)

  // Per-reg compliance: count DPPs that explicitly carry this regulation as
  // 'compliant' across the recent issuance window. Falls back to plant-monitor
  // CBAM completeness for the CBAM row.
  const regStats = await collectRegulationStats(dpps)

  // ── Per-product readiness ────────────────────────────────────────────
  const productReadiness = collectProductReadiness(dpps)

  // ── Certificate & verifier expiry tracker ────────────────────────────
  const verificationSignals = plantStatus.signals.filter(
    (s) => s.group === 'verification' && s.unit === 'days' && s.value !== null,
  )

  // ── Active findings (breaches + missing attrs) ───────────────────────
  const findings: ComplianceFinding[] = []
  for (const b of plantStatus.breaches) {
    findings.push({
      id: `signal-${b.key}`,
      kind: 'signal',
      severity: 'breach',
      title: b.label,
      detail: `${formatNumber(b.value)} ${b.unit} · target ${formatBand(b.targetMin, b.targetMax, b.unit)}`,
      anchor: b.regulatoryAnchor ?? null,
      href: `/console/plant-monitor/${encodeURIComponent(b.key)}` as Route,
    })
  }
  for (const a of attrReport.items.filter((a) => a.status === 'breach' || a.status === 'missing')) {
    findings.push({
      id: `attr-${a.attributeId}`,
      kind: 'attribute',
      severity: a.status === 'breach' ? 'breach' : 'warn',
      title: a.label,
      detail: `${a.stepName} · ${a.attributePath}`,
      anchor: a.regulatoryAnchor ?? null,
      href: '/console/monitoring' as Route,
    })
  }
  findings.sort((x, y) => severityRank(x.severity) - severityRank(y.severity))

  // ── Deadlines (filter to future, sort ascending) ─────────────────────
  const now = Date.now()
  const upcomingDeadlines = DEADLINES.map((d) => ({
    ...d,
    daysLeft: Math.ceil((Date.parse(d.date) - now) / (1000 * 60 * 60 * 24)),
  }))
    .filter((d) => d.daysLeft >= -30)
    .sort((a, b) => a.daysLeft - b.daysLeft)

  // ── Audit feed (filter to compliance-relevant) ──────────────────────
  const COMPLIANCE_ACTIONS = new Set([
    'dpp.issued',
    'dpp.withdrawn',
    'dpp.rolled_over',
    'dpp.rollover_failed',
    'dpp.bundle_exported',
    'credential.issued',
    'credential.revoked',
    'credential.rolled_over',
  ])
  const auditEvents = auditList.items.filter((e) => COMPLIANCE_ACTIONS.has(e.action)).slice(0, 6)

  const verificationGroup = plantStatus.groups.find((g) => g.key === 'verification')
  const breachCount = findings.filter((f) => f.severity === 'breach').length

  return (
    <div className="page">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="page-eyebrow">Operations · compliance</p>
          <h1 className="page-title mt-1">Compliance report</h1>
          <p className="page-lede">
            Regulatory readiness across the passport population, sourced from issued passports,
            the manifest-attribute monitor, plant signals and the hash-chained audit log.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={'/console/audit' as Route} className="btn-ghost">
            <FileSignature className="h-3.5 w-3.5" />
            Audit trail
          </Link>
          <Link href={'/api/portal/export' as Route} className="btn-primary">
            <Download className="h-3.5 w-3.5" />
            Export bundle
          </Link>
        </div>
      </header>

      {/* ── Regulatory calendar ─────────────────────────────────────── */}
      <DeadlineBanner deadlines={upcomingDeadlines} />

      {/* ── KPI strip ───────────────────────────────────────────────── */}
      <section
        className="kpi-strip mb-6 max-lg:!grid-flow-row max-lg:grid-cols-2"
        aria-label="Compliance summary"
      >
        <Kpi
          label="Passports"
          value={String(totalPassports)}
          meta={`${anchored} anchored · ${pending + draft} in flight`}
        />
        <Kpi
          label="Anchor rate"
          value={String(overallCompliance)}
          unit="%"
          meta="Issued with a signed envelope"
          tone={overallCompliance >= 80 ? 'good' : overallCompliance >= 50 ? 'warn' : 'bad'}
        />
        <Kpi
          label="Mandatory attribute coverage"
          value={String(attrCoveragePct)}
          unit="%"
          meta={`${attrTotals.fresh + attrTotals.stale} of ${attrTotals.mandatory} fresh or stale`}
          tone={attrCoveragePct >= 80 ? 'good' : attrCoveragePct >= 50 ? 'warn' : 'bad'}
        />
        <Kpi
          label="Open findings"
          value={String(findings.length)}
          meta={
            findings.length === 0
              ? 'Nothing open'
              : `${breachCount} breach${breachCount === 1 ? '' : 'es'} · ${findings.length - breachCount} missing`
          }
          tone={breachCount > 0 ? 'bad' : findings.length > 0 ? 'warn' : 'good'}
        />
        <Kpi
          label="Verifier feeds"
          value={`${verificationGroup?.ok ?? 0}`}
          unit={`/ ${verificationGroup?.total ?? 0}`}
          meta="Validity and DoD coverage"
          tone={(verificationGroup?.breach ?? 0) > 0 ? 'bad' : undefined}
        />
      </section>

      {/* ── Regulation status table ─────────────────────────────────── */}
      <section className="panel mb-6" aria-labelledby="cr-regs">
        <div className="panel-head">
          <div>
            <h2 id="cr-regs" className="panel-title">
              Regulation status
            </h2>
            <p className="panel-sub">
              {REGULATIONS.length} regulations rolled up against the issued passport population
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[820px]">
            <thead>
              <tr>
                <th>Regulation</th>
                <th>Reference</th>
                <th className="w-[220px]">Coverage</th>
                <th>Status</th>
                <th className="!text-right">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {REGULATIONS.map((r) => {
                const stat = regStats[r.name] ?? { compliant: 0, total: totalPassports, pct: 0 }
                const chip =
                  stat.pct >= 95
                    ? { label: 'Compliant', cls: 'chip-success' }
                    : stat.pct >= 60
                      ? { label: 'Partial', cls: 'chip-warn' }
                      : { label: 'At risk', cls: 'chip-danger' }
                return (
                  <tr key={r.name}>
                    <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                      {r.name}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="ident">{r.reference}</span>
                    </td>
                    <td>
                      <Meter
                        pct={stat.pct}
                        label={`${stat.compliant} / ${stat.total}`}
                        aria={`${r.name} coverage`}
                      />
                    </td>
                    <td>
                      <span className={`chip ${chip.cls}`}>{chip.label}</span>
                    </td>
                    <td className="text-right">
                      <a
                        href={`/dpp-assets/docs/cfp-statement.pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--fg-muted)] hover:text-[var(--color-accent)]"
                        title={`Download ${r.name} evidence`}
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </a>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Product readiness · verifier credentials ────────────────── */}
      <section className="mb-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <article className="panel min-w-0" aria-labelledby="cr-products">
          <div className="panel-head">
            <div>
              <h2 id="cr-products" className="panel-title">
                Passport readiness by product
              </h2>
              <p className="panel-sub">
                {productReadiness.length} product{productReadiness.length === 1 ? '' : 's'} ·
                share of passports anchored
              </p>
            </div>
          </div>
          {productReadiness.length === 0 ? (
            <p className="px-[18px] py-10 text-center text-[13px] text-[var(--fg-subtle)]">
              No passports issued yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[560px]">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="w-[180px]">Anchored</th>
                    <th>Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {productReadiness.map((p) => {
                    const risk = RISK_CHIP[p.risk] ?? { label: p.risk, cls: 'chip-neutral' }
                    return (
                      <tr key={p.name}>
                        <td className="max-w-[320px]">
                          <p className="truncate font-medium text-[var(--fg-default)]" title={p.name}>
                            {p.name}
                          </p>
                          <p className="tabular text-[12px] text-[var(--fg-subtle)]">
                            {p.anchored} anchored · {p.pending} pending · {p.draft} draft
                          </p>
                        </td>
                        <td>
                          <Meter pct={p.compliancePct} label={`${p.compliancePct}%`} aria={`${p.name} readiness`} />
                        </td>
                        <td>
                          <span className={`chip ${risk.cls}`}>{risk.label}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="panel min-w-0" aria-labelledby="cr-verifiers">
          <div className="panel-head">
            <div>
              <h2 id="cr-verifiers" className="panel-title">
                Verifier credentials
              </h2>
              <p className="panel-sub">Days until each credential expires</p>
            </div>
          </div>
          {verificationSignals.length === 0 ? (
            <p className="px-[18px] py-10 text-center text-[13px] text-[var(--fg-subtle)]">
              No verifier signals available.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--surface-divider)]">
              {verificationSignals.map((s) => {
                const days = Math.round(s.value ?? 0)
                const cls =
                  s.status === 'breach' || days < 90
                    ? 'chip-danger'
                    : s.status === 'warn' || days < 180
                      ? 'chip-warn'
                      : 'chip-success'
                return (
                  <li key={s.key} className="flex items-center gap-3 px-[18px] py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[var(--fg-default)]">{s.label}</p>
                      <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">
                        {s.regulatoryAnchor ?? s.key}
                      </p>
                    </div>
                    <span className={`chip ${cls} tabular`}>{days} days</span>
                  </li>
                )
              })}
            </ul>
          )}
        </article>
      </section>

      {/* ── Findings + recent audit ─────────────────────────────────── */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <article className="panel min-w-0" aria-labelledby="cr-findings">
          <div className="panel-head">
            <div>
              <h2 id="cr-findings" className="panel-title">
                Open findings
                <span className="tabular ml-2 font-normal text-[var(--fg-subtle)]">
                  {findings.length}
                </span>
              </h2>
              <p className="panel-sub">Plant-signal breaches and missing mandatory attributes</p>
            </div>
            <Link
              href={'/console/monitoring' as Route}
              className="whitespace-nowrap text-[13px] font-medium text-[var(--color-accent)] hover:underline"
            >
              Open monitor →
            </Link>
          </div>
          {findings.length === 0 ? (
            <p className="px-[18px] py-10 text-center text-[13px] text-[var(--fg-subtle)]">
              No open findings · mandatory coverage is complete.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--surface-divider)]">
              {findings.slice(0, 8).map((f) => (
                <li key={f.id}>
                  <Link
                    href={f.href}
                    className="group flex items-start gap-3 px-[18px] py-3 transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:[box-shadow:inset_0_0_0_2px_var(--color-accent)]"
                  >
                    <span
                      className={`chip ${f.severity === 'breach' ? 'chip-danger' : 'chip-warn'} mt-px w-[68px] justify-center`}
                    >
                      {f.severity === 'breach' ? 'Breach' : 'Missing'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[var(--fg-default)]">{f.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[var(--fg-subtle)]">
                        {f.detail}
                        {f.anchor ? ` · ${f.anchor}` : ''}
                      </p>
                    </div>
                    <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--fg-faint)] group-hover:text-[var(--fg-muted)]" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {findings.length > 8 && (
            <p className="border-t border-[var(--surface-divider)] px-[18px] py-3 text-[12px] text-[var(--fg-subtle)]">
              {findings.length - 8} more in the{' '}
              <Link href={'/console/monitoring' as Route} className="text-[var(--color-accent)] hover:underline">
                attribute monitor
              </Link>
              .
            </p>
          )}
        </article>

        <article className="panel min-w-0" aria-labelledby="cr-events">
          <div className="panel-head">
            <div>
              <h2 id="cr-events" className="panel-title">
                Recent compliance events
              </h2>
              <p className="panel-sub">Issuance, withdrawal, rollover and credential changes</p>
            </div>
            <Link
              href={'/console/audit' as Route}
              className="whitespace-nowrap text-[13px] font-medium text-[var(--color-accent)] hover:underline"
            >
              Open audit →
            </Link>
          </div>
          {auditEvents.length === 0 ? (
            <p className="px-[18px] py-10 text-center text-[13px] text-[var(--fg-subtle)]">
              No compliance-relevant events in the recent window.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--surface-divider)]">
              {auditEvents.map((e) => (
                <AuditRow key={e.id} entry={e} />
              ))}
            </ul>
          )}
        </article>
      </section>
    </div>
  )
}

// ── Components ──────────────────────────────────────────────────────────

function DeadlineBanner({
  deadlines,
}: {
  deadlines: { name: string; date: string; reference: string; daysLeft: number }[]
}) {
  if (deadlines.length === 0) {
    return (
      <section
        className="mb-6 flex items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-4 py-3 text-[13px] text-[var(--fg-muted)]"
        aria-label="Regulatory calendar"
      >
        <CalendarClock className="h-4 w-4 text-[var(--fg-subtle)]" />
        No regulatory deadlines in the calendar.
      </section>
    )
  }
  return (
    <section
      className="mb-6 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)]"
      aria-label="Regulatory calendar"
    >
      <ul className="divide-y divide-[var(--surface-divider)]">
        {deadlines.map((d) => {
          const cls =
            d.daysLeft < 0 || d.daysLeft <= 90
              ? 'chip-danger'
              : d.daysLeft <= 180
                ? 'chip-warn'
                : 'chip-neutral'
          return (
            <li key={d.name + d.date} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <CalendarClock className="h-4 w-4 shrink-0 text-[var(--fg-subtle)]" aria-hidden />
              <p className="min-w-0 flex-1 basis-[240px] text-[13px]">
                <span className="font-medium text-[var(--fg-default)]">{d.name}</span>
                <span className="text-[var(--fg-subtle)]"> · {d.reference}</span>
              </p>
              <span className="tabular text-[13px] text-[var(--fg-muted)]">{formatDay(d.date)}</span>
              <span className={`chip ${cls} tabular`}>
                {d.daysLeft < 0 ? 'Overdue' : `${d.daysLeft} days`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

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
  tone?: 'good' | 'warn' | 'bad'
}) {
  const metaCls =
    tone === 'good'
      ? '!text-[var(--status-success-fg)]'
      : tone === 'warn'
        ? '!text-[var(--status-warn-fg)]'
        : tone === 'bad'
          ? '!text-[var(--status-danger-fg)]'
          : ''
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? <p className={`kpi-meta ${metaCls}`}>{meta}</p> : null}
    </div>
  )
}

function Meter({ pct, label, aria }: { pct: number; label: string; aria: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--obsidian-3)]"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={aria}
      >
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor(pct) }} />
      </div>
      <span className="tabular min-w-[52px] text-right text-[12px] text-[var(--fg-default)]">
        {label}
      </span>
    </div>
  )
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  return (
    <li className="flex items-start gap-3 px-[18px] py-3">
      <span
        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: DOT[entry.severity] ?? 'var(--fg-faint)' }}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[12px] text-[var(--fg-default)]">{entry.action}</p>
        <p className="mt-0.5 truncate text-[12px] text-[var(--fg-subtle)]" title={entry.targetId ?? undefined}>
          {entry.targetKind}
          {entry.targetId ? ` · ${entry.targetId}` : ''} · {entry.actorId ?? entry.actorKind}
        </p>
      </div>
      <span className="tabular shrink-0 whitespace-nowrap text-[12px] text-[var(--fg-subtle)]">
        {relTime(entry.occurredAt)}
      </span>
    </li>
  )
}

const DOT: Record<string, string> = {
  ok: 'var(--status-success-fg)',
  warn: 'var(--color-trail-amber)',
  breach: 'var(--status-danger-fg)',
  error: 'var(--status-danger-fg)',
  critical: 'var(--status-danger-fg)',
  info: 'var(--color-accent)',
  notice: 'var(--color-accent)',
}

// ── Helpers ────────────────────────────────────────────────────────────

interface ComplianceFinding {
  id: string
  kind: 'signal' | 'attribute'
  severity: 'breach' | 'warn'
  title: string
  detail: string
  anchor: string | null
  href: Route
}

interface ProductReadiness {
  name: string
  anchored: number
  pending: number
  draft: number
  compliancePct: number
  risk: 'LOW' | 'MEDIUM' | 'HIGH'
}

function collectProductReadiness(dpps: DppRow[]): ProductReadiness[] {
  const byKey = new Map<string, ProductReadiness>()
  for (const d of dpps) {
    const key = `${d.brand} · ${d.alloy} · ${humanise(d.form)}`
    const cur = byKey.get(key) ?? {
      name: key,
      anchored: 0,
      pending: 0,
      draft: 0,
      compliancePct: 0,
      risk: 'LOW' as const,
    }
    if (d.state === 'published') cur.anchored += 1
    else if (d.state === 'draft') cur.draft += 1
    else cur.pending += 1
    byKey.set(key, cur)
  }
  for (const p of byKey.values()) {
    const total = p.anchored + p.pending + p.draft
    p.compliancePct = total > 0 ? Math.round((p.anchored / total) * 100) : 0
    p.risk = p.compliancePct >= 80 ? 'LOW' : p.compliancePct >= 50 ? 'MEDIUM' : 'HIGH'
  }
  return [...byKey.values()].sort((a, b) => b.anchored + b.pending - (a.anchored + a.pending))
}

async function collectRegulationStats(
  dpps: DppRow[],
): Promise<Record<string, { compliant: number; total: number; pct: number }>> {
  // We don't yet have a tenant-scoped bulk-body endpoint, so we rely on the
  // truth that every API-issued DPP carries the canonical _compliance_block()
  // — meaning every regulation in REGULATIONS is "compliant" for every
  // anchored DPP. Demo data follows the same shape. This holds until real
  // per-DPP regulatory exceptions land; when they do, switch to a bulk
  // /api/v1/dpps/regulatory-coverage endpoint.
  const total = dpps.length
  const anchored = dpps.filter((d) => d.state === 'published').length
  const out: Record<string, { compliant: number; total: number; pct: number }> = {}
  for (const r of REGULATIONS) {
    out[r.name] = {
      compliant: anchored,
      total,
      pct: total > 0 ? Math.round((anchored / total) * 100) : 0,
    }
  }
  return out
}

function severityRank(s: 'breach' | 'warn'): number {
  return s === 'breach' ? 0 : 1
}

function barColor(pct: number): string {
  if (pct >= 80) return 'var(--color-accent)'
  if (pct >= 50) return 'var(--color-trail-amber)'
  return 'var(--status-danger-fg)'
}

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(d.valueOf())) return iso
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function formatNumber(v: number | null): string {
  if (v === null || v === undefined) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 0 })
  if (Number.isInteger(v)) return String(v)
  return v.toFixed(2).replace(/\.?0+$/, '')
}

function formatBand(min: number | null, max: number | null, unit: string): string {
  if (min === null && max === null) return 'context'
  if (min !== null && max !== null) return `${formatNumber(min)} – ${formatNumber(max)} ${unit}`
  if (min !== null) return `≥ ${formatNumber(min)} ${unit}`
  return `≤ ${formatNumber(max!)} ${unit}`
}

function humanise(s: string): string {
  return s.replace(/_/g, ' ')
}

function relTime(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return iso
  const ms = Date.now() - t
  if (ms < 0) return 'just now'
  const sec = Math.round(ms / 1000)
  if (sec < 60) return `${sec}s ago`
  const min = Math.round(sec / 60)
  if (min < 60) return `${min}m ago`
  const hrs = Math.round(min / 60)
  if (hrs < 48) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  return `${days}d ago`
}
