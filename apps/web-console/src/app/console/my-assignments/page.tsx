import Link from 'next/link'
import { Inbox, Lock } from 'lucide-react'

import { currentUser } from '@/lib/auth'
import { fetchAssignmentInbox } from '@/lib/draft-api'
import { AssignmentSubmitter } from './AssignmentSubmitter'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function MyAssignmentsPage() {
  const user = await currentUser()
  const assignments = await fetchAssignmentInbox(user.email)

  const pending = assignments.filter((a) => a.status === 'pending' || a.status === 'accepted')
  const completed = assignments.filter((a) => a.status === 'submitted')
  const revoked = assignments.filter((a) => a.status === 'revoked')

  return (
    <div className="page">
      <header className="mb-6">
        <p className="page-eyebrow">External assignments</p>
        <h1 className="page-title mt-1">My assignments</h1>
        <p className="page-lede">
          Attributes other tenants have asked you to supply for their digital product passports.
          You can only see and submit values for the items below; every other tenant surface is
          locked.
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-[var(--fg-subtle)]">
          <Lock className="h-3 w-3" />
          Showing assignments for <span className="font-medium text-[var(--fg-muted)]">{user.email}</span>
        </p>
      </header>

      <Section title="Awaiting your input" count={pending.length}>
        {pending.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <Inbox className="h-5 w-5 text-[var(--fg-faint)]" aria-hidden />
            <p className="text-[13px] font-medium text-[var(--fg-default)]">Nothing waiting on you</p>
            <p className="max-w-sm text-[12px] text-[var(--fg-subtle)]">
              When another tenant delegates a passport attribute to {user.email}, it appears here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--surface-divider)]">
            {pending.map((a) => (
              <li key={a.id}>
                <AssignmentRow assignment={a} canSubmit />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {completed.length > 0 && (
        <Section title="Submitted" count={completed.length}>
          <ul className="divide-y divide-[var(--surface-divider)]">
            {completed.map((a) => (
              <li key={a.id}>
                <AssignmentRow assignment={a} canSubmit={false} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {revoked.length > 0 && (
        <Section title="Revoked" count={revoked.length}>
          <ul className="divide-y divide-[var(--surface-divider)]">
            {revoked.map((a) => (
              <li key={a.id}>
                <AssignmentRow assignment={a} canSubmit={false} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

function Section({
  title,
  count,
  children,
}: {
  title: string
  count: number
  children: React.ReactNode
}) {
  return (
    <section className="panel mb-6">
      <div className="panel-head !items-center">
        <h2 className="panel-title">
          {title}
          <span className="tabular ml-2 font-normal text-[var(--fg-subtle)]">{count}</span>
        </h2>
      </div>
      {children}
    </section>
  )
}

function AssignmentRow({
  assignment,
  canSubmit,
}: {
  assignment: import('@/lib/draft-api').InboxAssignment
  canSubmit: boolean
}) {
  return (
    <div className="px-[18px] py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[14px] font-medium text-[var(--fg-default)]">
              {assignment.manifestAttr.label}
            </p>
            {assignment.manifestAttr.necessity === 'mandatory' && (
              <span className="chip chip-warn chip-plain">Required</span>
            )}
            {assignment.manifestAttr.regulatoryAnchor && (
              <span className="chip chip-neutral chip-plain">
                {assignment.manifestAttr.regulatoryAnchor}
              </span>
            )}
          </div>
          <p className="mt-1 break-all font-mono text-[12px] text-[var(--fg-subtle)]">
            {assignment.manifestAttr.attributePath}
          </p>
          <p className="mt-1.5 text-[13px] text-[var(--fg-muted)]">
            For <span className="font-medium text-[var(--fg-default)]">{assignment.draft.productName}</span>{' '}
            · cast <span className="font-mono text-[12px] text-[var(--fg-default)]">{assignment.draft.castNumber}</span>{' '}
            · DPP {assignment.manifestAttr.version}
          </p>
          {assignment.note && (
            <p className="mt-2 border-l-2 border-[var(--surface-border-strong)] pl-3 text-[13px] text-[var(--fg-muted)]">
              <span className="text-[var(--fg-subtle)]">Note from requester · </span>
              {assignment.note}
            </p>
          )}
        </div>
        <StatusChip status={assignment.status} />
      </div>

      {canSubmit && assignment.accessToken && (
        <div className="mt-3 max-w-xl">
          <AssignmentSubmitter accessToken={assignment.accessToken} />
        </div>
      )}
    </div>
  )
}

function StatusChip({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    submitted: { label: 'Submitted', cls: 'chip-success' },
    pending: { label: 'Pending', cls: 'chip-warn' },
    accepted: { label: 'Accepted', cls: 'chip-info' },
    revoked: { label: 'Revoked', cls: 'chip-danger' },
  }
  const s = map[status] ?? { label: status, cls: 'chip-neutral' }
  return <span className={`chip ${s.cls}`}>{s.label}</span>
}
