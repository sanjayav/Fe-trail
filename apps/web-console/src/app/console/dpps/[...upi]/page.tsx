import { notFound } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  Pencil,
  QrCode,
  ShieldCheck,
  Share2,
  Trash2,
} from 'lucide-react'

import { DppDocument, matchDemoPassport } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { fetchDppFull } from '@/lib/api'
import { exportUrl, viewerUrl } from '@/lib/viewer'

/** Merge a (sparse) live DB body with a rich demo body so the document always
 * renders the full RecAL/JRC-aligned layout. Live values win over demo
 * defaults; demo provides the missing sections (chemistry, processFlow,
 * documents, etc). Match is by UPI/cast pattern · same heuristic as the
 * public viewer. */
function enrichWithDemoFallback(
  liveBody: Record<string, unknown>,
  upi: string,
): Record<string, unknown> {
  const ident = (liveBody.identification ?? {}) as Record<string, unknown>
  const demo =
    matchDemoPassport(upi) ??
    matchDemoPassport((ident.tradeName as string) ?? '') ??
    matchDemoPassport((ident.gradeCode as string) ?? '') ??
    matchDemoPassport((ident.metal as string) ?? '') ??
    matchDemoPassport('ecozen')
  if (!demo) return liveBody
  // Shallow-merge each top-level section: keep live keys, fill missing keys
  // from demo. Live primitive sections (string/number) are kept as-is.
  const merged: Record<string, unknown> = { ...demo.body }
  for (const [k, v] of Object.entries(liveBody)) {
    if (v === null || v === undefined) continue
    if (
      typeof v === 'object' &&
      !Array.isArray(v) &&
      typeof merged[k] === 'object' &&
      merged[k] !== null &&
      !Array.isArray(merged[k])
    ) {
      merged[k] = { ...(merged[k] as Record<string, unknown>), ...(v as Record<string, unknown>) }
    } else {
      merged[k] = v
    }
  }
  return merged
}

interface PageProps {
  params: Promise<{ upi: string[] }>
}

export const dynamic = 'force-dynamic'

export default async function DppDetailPage({ params }: PageProps) {
  const { upi: segments } = await params
  const upi = segments.map(decodeURIComponent).join('/')
  const dpp = await fetchDppFull(upi)
  if (!dpp) notFound()

  const liveBody = (dpp.dpp ?? {}) as Record<string, unknown>
  const body = enrichWithDemoFallback(liveBody, upi)
  const ident = (body.identification ?? {}) as Record<string, unknown>
  const meta = (body.meta ?? {}) as Record<string, unknown>
  const isPublished = dpp.state === 'published'
  // Only show a compliance score the passport actually carries.
  const score = typeof meta.complianceScore === 'number' ? meta.complianceScore : null
  const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
  const title =
    str(ident.tradeName) ?? str(ident.brand) ?? str(ident.gradeCode) ?? str(ident.productName) ?? 'Passport'
  const subtitle = [str(ident.gradeCode), str(ident.metal)].filter((v) => v && v !== title).join(' · ')

  return (
    <div className="page">
      <Link
        href="/console/dpps"
        className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Passports
      </Link>

      {/* Header · identity on the left, operator actions on the right. Same
          actions as the public viewer's ExportToolbar plus tenant-only
          controls (Edit, Recall). */}
      <header className="mb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title">{title}</h1>
            <Chip tone={isPublished ? 'success' : 'neutral'}>{dpp.state}</Chip>
            {score !== null ? (
              <Chip tone="neutral" plain>
                EU compliance {score}%
              </Chip>
            ) : null}
          </div>
          <p className="page-lede">
            {subtitle ? `${subtitle} · ` : ''}DPP {(body.dppVersion as string) ?? '1.0'} · operator view
          </p>
        </div>
      </header>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/console/create-passport" className="btn-ghost">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
          </Link>
          <div
            className="inline-flex h-[34px] items-stretch overflow-hidden rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)]"
            role="group"
            aria-label="Export"
          >
            <ExportLink href={exportUrl(upi, 'dpp.json')} icon={<FileJson className="h-3.5 w-3.5" />} label="JSON" />
            <ExportLink href={exportUrl(upi, 'credential.vc.json')} icon={<ShieldCheck className="h-3.5 w-3.5" />} label="VC" />
            <ExportLink href={exportUrl(upi, 'qr.svg')} icon={<QrCode className="h-3.5 w-3.5" />} label="QR" />
            <ExportLink href={exportUrl(upi, 'report.pdf')} icon={<Download className="h-3.5 w-3.5" />} label="PDF" />
          </div>
          <a href="#" className="btn-ghost">
            <Share2 className="h-3.5 w-3.5" aria-hidden /> Share
          </a>
          <Link href="/console/eu-registry" className="btn-ghost">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success-fg)]" aria-hidden /> EU check
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isPublished && (
            <Link
              href="#"
              className="btn-ghost !border-[var(--status-danger-bg)] !text-[var(--status-danger-fg)] hover:!bg-[var(--status-danger-bg)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Recall
            </Link>
          )}
          <a href={viewerUrl(upi)} target="_blank" rel="noreferrer" className="btn-primary">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View public passport
          </a>
        </div>
      </div>

      {/* Provenance strip · UPI / issued / SHA-256 / signature */}
      <dl className="kpi-strip mb-6 max-lg:!grid-flow-row max-lg:grid-cols-2 max-sm:grid-cols-1">
        <ProvenanceItem label="UPI" value={upi} mono />
        <ProvenanceItem label="Issued" value={formatTimestamp(dpp.issuedAt)} />
        <ProvenanceItem label="Body SHA-256" value={dpp.signatureRef?.bodySha256 ?? '—'} mono />
        <ProvenanceItem
          label="Signature"
          value={`${dpp.signatureRef?.algorithm ?? '—'}${dpp.signatureRef?.value ? ` · ${dpp.signatureRef.value.slice(0, 24)}…` : ''}`}
          mono
        />
      </dl>

      {/* The same DPP document the public viewer renders · single source of
          truth for what a passport looks like, reused via @dpp/ui. */}
      <div className="panel overflow-hidden">
        <DppDocument
          dpp={{
            dpp: body,
            issuedAt: dpp.issuedAt,
            isDemo: false,
          }}
        />
      </div>
    </div>
  )
}

function ExportLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-1.5 px-3 text-[13px] font-[550] text-[var(--fg-default)] transition-colors hover:bg-[var(--surface-hover)] [&+&]:border-l [&+&]:border-[var(--surface-border)]"
    >
      <span aria-hidden>{icon}</span>
      {label}
    </a>
  )
}

function ProvenanceItem({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="kpi min-w-0 !py-3">
      <dt className="kpi-label">{label}</dt>
      <dd className="mt-1 truncate text-[13px] text-[var(--fg-default)]" title={value}>
        {mono ? <span className="ident !text-[var(--fg-default)]">{value}</span> : <span className="tabular">{value}</span>}
      </dd>
    </div>
  )
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
  } catch {
    return iso
  }
}
