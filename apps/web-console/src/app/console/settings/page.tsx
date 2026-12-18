import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import { currentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/**
 * Tenant Settings · v1.0 ships read-only views of the platform config that's
 * currently applied. Editable panels (branding, webhooks UI, API keys) land in
 * Sprint 8 alongside the Super Admin tenants tab.
 *
 * Required role: tenant_admin or it_administrator (page-level · the settings
 * shell would normally route you out otherwise; we leave that to the layout
 * tier).
 */
export default async function SettingsPage() {
  const user = await currentUser()
  // The web side reads NEXT_PUBLIC_API_BASE_URL but the actual platform
  // identity (issuer DID, signing provider, JWT issuer) is configured on the
  // API. We surface what's safely visible client-side.
  const issuerDid = process.env.NEXT_PUBLIC_DPP_ISSUER_DID ?? 'did:web:dpp.ega.local'
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000'
  const env = (process.env.DPP_ENV ?? 'development') as 'development' | 'staging' | 'production'

  return (
    <div className="page">
      <PageHeader
        title="Settings"
        lede="Tenant configuration currently applied. Read-only until editable panels ship in Sprint 8."
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Tenant profile">
          <Field label="Slug" value={user.tenantSlug} mono />
          <Field label="Tenant ID" value={String(user.tenantId)} mono />
          <Field label="Active session" value={`${user.displayName} · ${user.role}`} />
        </Section>

        <Section title="Authentication">
          <Field
            label="JWT verification"
            value={
              env === 'production'
                ? 'JWKS-verified asymmetric (RS256/ES256)'
                : 'Dev HS256 fallback (boot validator forbids in production)'
            }
          />
          <Field label="Audience" value="dpp-api" mono />
          <Field
            label="Tenancy claim"
            value={
              <span>
                <code className="ident">tnt</code> · pinned by IdP, never accepted from headers
              </span>
            }
          />
        </Section>

        <Section title="Issuer identity">
          <Field label="Issuer DID" value={issuerDid} mono />
          <Field label="Signature suite" value="Ed25519Signature2020" />
          <Field
            label="Signing provider"
            value={
              <span className="flex flex-wrap items-center gap-2">
                <Chip tone="neutral">Configured server-side</Chip>
                <span className="text-[12px] text-[var(--fg-subtle)]">local_file · env · aws_kms</span>
              </span>
            }
          />
          <Field label="DID document" value={`${apiBase}/.well-known/did.json`} mono link />
        </Section>

        <Section title="Reference data">
          <Field label="Schema contract" value="DPP 1.0 manifest (106 attributes)" />
          <Field label="CFP source" value="reference_cfp table (managed by verifier surface)" />
          <Field label="Brand presets" value="packages/schema/presets · version-pinned" />
        </Section>
      </div>

      <section className="panel mt-6">
        <header className="panel-head">
          <div>
            <p className="panel-title">Planned for Sprint 8</p>
            <p className="panel-sub">Not available yet</p>
          </div>
        </header>
        <ul className="grid grid-cols-1 gap-x-8 gap-y-2 px-[18px] py-4 text-[13px] text-[var(--fg-muted)] md:grid-cols-2">
          {PENDING.map((p) => (
            <li key={p} className="flex items-start gap-2">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-faint)]" aria-hidden />
              {p}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

const PENDING = [
  'Editable tenant profile (legal entity, GLN, branding)',
  'API key management with rotation and scoping',
  'Identifier catalogues (GTIN, facility UFI, alloy)',
  'Custom domain white-label for the public viewer',
  'Stripe Billing portal embed',
]

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <p className="panel-title">{title}</p>
      </header>
      <dl className="divide-y divide-[var(--surface-divider)]">{children}</dl>
    </section>
  )
}

function Field({
  label,
  value,
  mono,
  link,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
  link?: boolean
}) {
  const isString = typeof value === 'string'
  return (
    <div className="grid grid-cols-[160px_minmax(0,1fr)] items-baseline gap-4 px-[18px] py-3 max-sm:grid-cols-1 max-sm:gap-1">
      <dt className="text-[13px] text-[var(--fg-subtle)]">{label}</dt>
      <dd className="text-[13px] text-[var(--fg-default)]">
        {mono ? (
          link && isString ? (
            <a href={value as string} target="_blank" rel="noreferrer" className="ident break-all !text-[var(--color-accent)] hover:underline">
              {value}
            </a>
          ) : (
            <span className="ident break-all !text-[var(--fg-default)]">{value}</span>
          )
        ) : link && isString ? (
          <a
            href={value as string}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--color-accent)] hover:underline"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}
