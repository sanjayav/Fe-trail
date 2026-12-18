import Link from 'next/link'
import { notFound } from 'next/navigation'

import { BrandWordmark } from '@dpp/ui'

import { fetchAssignment } from './client'
import { AssignmentForm } from './AssignmentForm'

export const dynamic = 'force-dynamic'

/**
 * Supplier data-request page, reached by a single-use magic link. Server
 * Component; only the submit form hydrates. Styled on c6trail-obsidian tokens
 * in the VolTrail sign-in-card idiom: one centred column, hairline panels.
 */
export default async function AssignmentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const data = await fetchAssignment(token)
  if (!data) notFound()

  const { assignment, manifestAttr, draft, currentValue } = data
  const submitted = assignment.status === 'submitted'
  const revoked = assignment.status === 'revoked'

  return (
    <main className="min-h-screen bg-[var(--surface-page)] text-[var(--fg-default)]">
      <header className="border-b border-[var(--surface-divider)]">
        <div className="flex h-16 items-center px-4 sm:px-7">
          <Link href="/" aria-label="C6 Trail home" className="inline-flex">
            <BrandWordmark size={24} />
          </Link>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[600px] px-5 pt-14 pb-16 sm:pt-20">
        <header className="mb-8 text-center">
          <p className="text-[13px] font-medium text-[var(--fg-subtle)]">
            Digital Product Passport · Data request
          </p>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-[30px] leading-[1.12] font-semibold tracking-[-0.025em] text-balance text-[var(--fg-headline)] sm:text-[34px]">
            {draft.productBrand ?? 'HZL'} needs one piece of data from you.
          </h1>
          <p className="mx-auto mt-4 max-w-[52ch] text-[15px] leading-[1.65] text-[var(--fg-muted)]">
            For their digital product passport on cast{' '}
            <strong className="font-semibold whitespace-nowrap text-[var(--fg-default)]">{draft.castNumber}</strong> (
            {draft.productName}), they've asked you to provide{' '}
            <strong className="font-semibold text-[var(--fg-default)]">{manifestAttr.label}</strong>.
          </p>
        </header>

        <section className="mb-5 rounded-[var(--radius-xl)] border border-[var(--surface-border)] bg-[var(--surface-card)] p-6 sm:p-7">
          <p className="text-[11px] font-medium text-[var(--fg-subtle)]">Attribute</p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-[19px] font-semibold tracking-[-0.015em] text-[var(--fg-headline)]">
            {manifestAttr.label}
          </h2>
          <p className="mt-1 font-mono text-[11px] break-all text-[var(--fg-subtle)]">
            {manifestAttr.attributePath}
          </p>

          {manifestAttr.description && (
            <p className="mt-4 text-[14px] leading-6 text-[var(--fg-muted)]">{manifestAttr.description}</p>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {manifestAttr.necessity === 'mandatory' && (
              <span className="inline-flex h-6 items-center rounded-[var(--radius-sm)] bg-[var(--status-warn-bg)] px-2 text-[11px] font-semibold text-[var(--status-warn-fg)]">
                Required
              </span>
            )}
            {manifestAttr.regulatoryAnchor && (
              <span className="inline-flex h-6 items-center rounded-[var(--radius-sm)] bg-[var(--status-info-bg)] px-2 text-[11px] font-medium text-[var(--status-info-fg)]">
                {manifestAttr.regulatoryAnchor}
              </span>
            )}
            <span className="inline-flex h-6 items-center rounded-[var(--radius-sm)] bg-[var(--status-neutral-bg)] px-2 text-[11px] font-medium text-[var(--status-neutral-fg)]">
              DPP {manifestAttr.version}
            </span>
          </div>

          {assignment.note && (
            <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--surface-divider)] bg-[var(--surface-recessed)] p-4">
              <p className="text-[11px] font-medium text-[var(--fg-subtle)]">Note from {assignment.assignedBy}</p>
              <p className="mt-1 text-[13px] leading-6 text-[var(--fg-muted)]">{assignment.note}</p>
            </div>
          )}
        </section>

        {revoked ? (
          <Banner tone="muted">This request has been withdrawn. No action is needed.</Banner>
        ) : submitted ? (
          <Banner tone="success">
            You've already submitted this · thank you. The requester has the value{' '}
            {currentValue !== null ? (
              <code className="font-mono text-[12px] text-[var(--fg-default)]">{stringify(currentValue)}</code>
            ) : null}
            .
          </Banner>
        ) : (
          <AssignmentForm
            token={token}
            initial={currentValue}
            assigneeName={assignment.assigneeName ?? assignment.assigneeEmail}
          />
        )}

        <footer className="mt-12 border-t border-[var(--surface-divider)] pt-6 text-[12px] leading-5 text-[var(--fg-subtle)]">
          <p>
            This single-use access link only authorises submission of one attribute. Your submitted
            value will appear in the producer's audit log alongside your email · please keep this
            link confidential.
          </p>
        </footer>
      </div>
    </main>
  )
}

function Banner({ tone, children }: { tone: 'success' | 'muted'; children: React.ReactNode }) {
  const cls =
    tone === 'success'
      ? 'border-[var(--status-success-bg)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
      : 'border-[var(--surface-border)] bg-[var(--status-neutral-bg)] text-[var(--status-neutral-fg)]'
  return (
    <div role="status" className={`rounded-[var(--radius-lg)] border ${cls} p-5 text-[14px] leading-6`}>
      {children}
    </div>
  )
}

function stringify(v: unknown): string {
  if (typeof v === 'string') return v
  return JSON.stringify(v)
}
