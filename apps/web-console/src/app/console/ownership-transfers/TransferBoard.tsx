'use client'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowRightLeft,
  Check,
  ChevronRight,
  CircleDashed,
  CircleSlash,
  Clock,
  ExternalLink,
  FileText,
  Recycle,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react'
import { useMemo, useState, useTransition, type ReactNode } from 'react'

import { toast } from '@dpp/ui'

import { cancelTransferAction, rejectTransferAction, settleTransferAction } from './actions'
import type { Transfer, TransferKind, TransferState } from './store'

const KIND_LABEL: Record<TransferKind, string> = {
  ownership: 'Ownership',
  custody: 'Custody',
  end_of_life: 'End of life',
}

const KIND_ICON: Record<TransferKind, React.ComponentType<{ className?: string }>> = {
  ownership: ArrowRightLeft,
  custody: Truck,
  end_of_life: Recycle,
}

const KIND_TINT: Record<TransferKind, { bg: string; fg: string; ring: string }> = {
  ownership: { bg: 'var(--status-info-bg)', fg: 'var(--status-info-fg)', ring: 'transparent' },
  custody: { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)', ring: 'transparent' },
  end_of_life: { bg: 'var(--status-success-bg)', fg: 'var(--status-success-fg)', ring: 'transparent' },
}

interface ColumnDef {
  key: 'pending_countersign' | 'settled' | 'closed'
  label: string
  hint: string
  accent: string
  bg: string
  fg: string
  /** Which transfer states feed into this column. */
  match: (s: TransferState) => boolean
  icon: React.ComponentType<{ className?: string }>
}

const COLUMNS: ColumnDef[] = [
  {
    key: 'pending_countersign',
    label: 'Pending countersign',
    hint: 'Waiting on recipient',
    accent: 'var(--color-trail-amber)',
    bg: 'transparent',
    fg: 'var(--status-warn-fg)',
    match: (s) => s === 'pending_countersign' || s === 'draft',
    icon: Clock,
  },
  {
    key: 'settled',
    label: 'Settled',
    hint: 'VC issued · audit-logged',
    accent: 'var(--color-accent)',
    bg: 'transparent',
    fg: 'var(--status-success-fg)',
    match: (s) => s === 'settled',
    icon: Check,
  },
  {
    key: 'closed',
    label: 'Closed',
    hint: 'Rejected · disputed',
    accent: 'var(--fg-faint)',
    bg: 'transparent',
    fg: 'var(--status-neutral-fg)',
    match: (s) => s === 'rejected' || s === 'disputed',
    icon: CircleSlash,
  },
]

export function TransferBoard({
  transfers,
  canAct,
}: {
  transfers: Transfer[]
  canAct: boolean
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = transfers.find((t) => t.id === openId) ?? null

  const buckets = useMemo(() => {
    return COLUMNS.map((col) => ({
      ...col,
      items: transfers.filter((t) => col.match(t.state)),
    }))
  }, [transfers])

  if (transfers.length === 0) {
    return (
      <div className="ot-board-empty">
        <p className="ot-board-empty__title">No transfers yet</p>
        <p className="ot-board-empty__sub">
          Initiate the first ownership transfer · the recipient countersigns and a Verifiable
          Credential is issued to their DID.
        </p>
      </div>
    )
  }

  return (
    <>
      <style>{BOARD_CSS}</style>
      <div className="ot-board">
        {buckets.map((col) => {
          const Icon = col.icon
          return (
            <section
              key={col.key}
              className="ot-col"
              style={{ ['--col-accent' as string]: col.accent }}
            >
              <header className="ot-col__head">
                <div className="ot-col__head-left">
                  <span className="ot-col__icon" style={{ color: col.fg }}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="ot-col__label">
                      {col.label}
                      <span className="ot-col__count">{col.items.length}</span>
                    </p>
                    <p className="ot-col__hint">{col.hint}</p>
                  </div>
                </div>
              </header>

              <ol className="ot-col__list">
                {col.items.length === 0 ? (
                    <li key={`${col.key}-empty`} className="ot-col__empty">
                      <CircleDashed className="h-3.5 w-3.5" />
                      <span>No transfers in this state</span>
                    </li>
                  ) : (
                    col.items.map((t, i) => (
                      <TransferCard
                        key={t.id}
                        t={t}
                        index={i}
                        isOpen={openId === t.id}
                        onOpen={() => setOpenId(t.id)}
                      />
                    ))
                  )}
              </ol>
            </section>
          )
        })}
      </div>

      <TransferDetailDrawer
        transfer={open}
        canAct={canAct}
        onClose={() => setOpenId(null)}
      />
    </>
  )
}

function TransferCard({
  t,
  index,
  isOpen,
  onOpen,
}: {
  t: Transfer
  index: number
  isOpen: boolean
  onOpen: () => void
}) {
  const Icon = KIND_ICON[t.kind]
  const tint = KIND_TINT[t.kind]
  const recipientInitial = t.toOrg.charAt(0).toUpperCase()
  const senderInitial = t.fromOrg.charAt(0).toUpperCase()

  return (
    <li data-index={index}>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className={`ot-card ${isOpen ? 'is-open' : ''}`}
      >
        <div className="ot-card__head">
          <span
            className="ot-card__kind"
            style={{ background: tint.bg, color: tint.fg, borderColor: tint.ring }}
          >
            <Icon className="h-3 w-3" />
            {KIND_LABEL[t.kind]}
          </span>
          {t.state === 'disputed' && (
            <span className="ot-card__badge" title="Disputed · under verifier review">
              <ShieldAlert className="h-3 w-3" />
            </span>
          )}
        </div>

        <p className="ot-card__product">{t.productLabel}</p>

        <div className="ot-card__chain">
          <span className="ot-card__avatar" title={t.fromOrg}>
            {senderInitial}
          </span>
          <span className="ot-card__chain-arrow" aria-hidden>
            <ChevronRight className="h-3 w-3" />
          </span>
          <span className="ot-card__avatar ot-card__avatar--recipient" title={t.toOrg}>
            {recipientInitial}
          </span>
          <p className="ot-card__recipient" title={t.toOrg}>
            {t.toOrg}
          </p>
        </div>

        <div className="ot-card__meta">
          <span className="ot-card__time" title={t.initiatedAt}>
            <Clock className="h-3 w-3" />
            {formatRelative(t.initiatedAt)}
          </span>
          {t.reference && (
            <span className="ot-card__ref" title={`Reference: ${t.reference}`}>
              <FileText className="h-3 w-3" />
              {t.reference}
            </span>
          )}
        </div>
      </button>
    </li>
  )
}

function TransferDetailDrawer({
  transfer,
  canAct,
  onClose,
}: {
  transfer: Transfer | null
  canAct: boolean
  onClose: () => void
}) {
  const [pending, startTransition] = useTransition()
  const reduceMotion = useReducedMotion()

  function settle() {
    if (!transfer) return
    startTransition(async () => {
      try {
        await settleTransferAction(transfer.id)
        toast({
          tone: 'success',
          title: 'Transfer settled',
          description: `VC issued · ${transfer.toOrg}`,
        })
      } catch (err) {
        toast({
          tone: 'error',
          title: 'Settle failed',
          description: err instanceof Error ? err.message : 'Unknown error',
        })
      }
    })
  }
  function reject() {
    if (!transfer) return
    startTransition(async () => {
      try {
        await rejectTransferAction(transfer.id)
        toast({ tone: 'warning', title: 'Transfer rejected', description: transfer.toOrg })
      } catch (err) {
        toast({
          tone: 'error',
          title: 'Reject failed',
          description: err instanceof Error ? err.message : 'Unknown error',
        })
      }
    })
  }
  function cancel() {
    if (!transfer) return
    startTransition(async () => {
      try {
        await cancelTransferAction(transfer.id)
        toast({ tone: 'info', title: 'Transfer cancelled', description: transfer.id })
      } catch (err) {
        toast({
          tone: 'error',
          title: 'Cancel failed',
          description: err instanceof Error ? err.message : 'Unknown error',
        })
      }
    })
  }

  return (
    <AnimatePresence>
      {transfer && (
        <>
          <motion.div
            key="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 z-[800] bg-[var(--surface-overlay)]"
            aria-hidden
          />
          <motion.aside
            key="drawer-panel"
            initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label={`Transfer ${transfer.id}`}
            className="ot-drawer"
          >
            <DrawerContents
              transfer={transfer}
              canAct={canAct}
              pending={pending}
              onSettle={settle}
              onReject={reject}
              onCancel={cancel}
              onClose={onClose}
            />
            <style>{DRAWER_CSS}</style>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

function DrawerContents({
  transfer,
  canAct,
  pending,
  onSettle,
  onReject,
  onCancel,
  onClose,
}: {
  transfer: Transfer
  canAct: boolean
  pending: boolean
  onSettle: () => void
  onReject: () => void
  onCancel: () => void
  onClose: () => void
}) {
  const Icon = KIND_ICON[transfer.kind]
  const tint = KIND_TINT[transfer.kind]
  return (
    <>
      <header className="ot-drawer__head">
        <div className="ot-drawer__head-block">
          <span
            className="ot-drawer__icon"
            style={{ background: tint.bg, color: tint.fg, borderColor: tint.ring }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="ot-drawer__eyebrow">{KIND_LABEL[transfer.kind]} transfer</p>
            <h2 className="ot-drawer__title">{transfer.productLabel}</h2>
          </div>
        </div>
        <button type="button" onClick={onClose} className="ot-drawer__close" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </header>

      <section className="ot-drawer__chain">
        <Party org={transfer.fromOrg} did={transfer.fromDid} role="From" />
        <div className="ot-drawer__chain-arrow" aria-hidden>
          <ChevronRight className="h-4 w-4" />
        </div>
        <Party org={transfer.toOrg} did={transfer.toDid} role="To" highlight />
      </section>

      <dl className="ot-drawer__grid">
        <Cell label="State">
          <StateChip state={transfer.state} />
        </Cell>
        <Cell label="Reference">
          {transfer.reference ? (
            <code className="ot-drawer__mono">{transfer.reference}</code>
          ) : (
            '—'
          )}
        </Cell>
        <Cell label="Initiated">
          <span className="ot-drawer__time">{formatAbsolute(transfer.initiatedAt)}</span>
          <span className="ot-drawer__sub">{formatRelative(transfer.initiatedAt)}</span>
        </Cell>
        <Cell label={transfer.state === 'settled' ? 'Settled' : 'Counter-signed'}>
          {transfer.settledAt || transfer.countersignedAt ? (
            <>
              <span className="ot-drawer__time">
                {formatAbsolute(transfer.settledAt ?? transfer.countersignedAt!)}
              </span>
              <span className="ot-drawer__sub">
                by {transfer.countersignedBy ?? '—'}
              </span>
            </>
          ) : (
            <span className="ot-drawer__sub">Awaiting recipient</span>
          )}
        </Cell>
        <Cell label="Initiated by">{transfer.initiatedBy}</Cell>
        <Cell label="Passport UPI">
          <code className="ot-drawer__mono ot-drawer__mono--break">{transfer.passportUpi}</code>
        </Cell>
      </dl>

      {transfer.credentialId && (
        <section className="ot-drawer__vc">
          <p className="ot-drawer__section-label">Verifiable credential</p>
          <div className="ot-drawer__vc-row">
            <span className="ot-drawer__vc-key">VC id</span>
            <code className="ot-drawer__mono">{transfer.credentialId}</code>
          </div>
          {transfer.bodySha256 && (
            <div className="ot-drawer__vc-row">
              <span className="ot-drawer__vc-key">Body SHA-256</span>
              <code className="ot-drawer__mono">{transfer.bodySha256}</code>
            </div>
          )}
        </section>
      )}

      {transfer.note && (
        <section className="ot-drawer__note">
          <p className="ot-drawer__section-label">Operator note</p>
          <p className="ot-drawer__note-body">{transfer.note}</p>
        </section>
      )}

      {canAct && transfer.state === 'pending_countersign' && (
        <footer className="ot-drawer__actions">
          <button
            type="button"
            onClick={onSettle}
            disabled={pending}
            className="ot-drawer__btn ot-drawer__btn--primary"
          >
            <Check className="h-3.5 w-3.5" />
            Counter-sign and settle
          </button>
          <button
            type="button"
            onClick={onReject}
            disabled={pending}
            className="ot-drawer__btn ot-drawer__btn--ghost"
          >
            <X className="h-3.5 w-3.5" />
            Reject
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="ot-drawer__btn ot-drawer__btn--danger"
          >
            Cancel
          </button>
        </footer>
      )}

      {transfer.state === 'settled' && transfer.credentialId && (
        <footer className="ot-drawer__actions">
          <a
            href="#"
            className="ot-drawer__btn ot-drawer__btn--primary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View VC envelope
          </a>
        </footer>
      )}
    </>
  )
}

function Party({
  org,
  did,
  role,
  highlight,
}: {
  org: string
  did: string
  role: string
  highlight?: boolean
}) {
  const initial = org.charAt(0).toUpperCase()
  return (
    <div className={`ot-party${highlight ? ' is-highlight' : ''}`}>
      <span className="ot-party__avatar">{initial}</span>
      <div className="min-w-0">
        <p className="ot-party__role">{role}</p>
        <p className="ot-party__org" title={org}>
          {org}
        </p>
        <p className="ot-party__did" title={did}>
          {did}
        </p>
      </div>
    </div>
  )
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ot-drawer__cell">
      <dt className="ot-drawer__cell-label">{label}</dt>
      <dd className="ot-drawer__cell-value">{children}</dd>
    </div>
  )
}

const STATE_CHIP: Record<TransferState, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'chip-neutral' },
  pending_countersign: { label: 'Pending countersign', cls: 'chip-warn' },
  settled: { label: 'Settled', cls: 'chip-success' },
  rejected: { label: 'Rejected', cls: 'chip-neutral' },
  disputed: { label: 'Disputed', cls: 'chip-danger' },
}

function StateChip({ state }: { state: TransferState }) {
  const s = STATE_CHIP[state]
  return <span className={`chip ${s.cls}`}>{s.label}</span>
}

// ── Activity feed ─────────────────────────────────────────────────────────

export function TransferActivityFeed({ transfers }: { transfers: Transfer[] }) {
  const events = useMemo(() => buildActivity(transfers).slice(0, 10), [transfers])
  if (events.length === 0) return null
  return (
    <>
      <style>{ACTIVITY_CSS}</style>
      <ol className="ot-activity">
          {events.map((ev) => (
            <li key={`${ev.transferId}-${ev.kind}-${ev.at}`} className="ot-activity__item">
              <span className="ot-activity__pip" style={{ background: ev.color }} aria-hidden />
              <div className="min-w-0">
                <p className="ot-activity__line">
                  <span className="ot-activity__actor">{ev.actor}</span>
                  <span className="ot-activity__verb"> {ev.verb} </span>
                  <span className="ot-activity__object">{ev.object}</span>
                </p>
                <p className="ot-activity__meta">
                  <span>{formatRelative(ev.at)}</span>
                  {ev.ref && (
                    <>
                      <span className="ot-activity__sep">·</span>
                      <code>{ev.ref}</code>
                    </>
                  )}
                </p>
              </div>
            </li>
          ))}
      </ol>
    </>
  )
}

interface ActivityEvent {
  transferId: string
  kind: 'initiated' | 'countersigned' | 'rejected' | 'settled' | 'disputed'
  at: string
  actor: string
  verb: string
  object: string
  color: string
  ref?: string
}

function buildActivity(transfers: Transfer[]): ActivityEvent[] {
  const events: ActivityEvent[] = []
  for (const t of transfers) {
    events.push({
      transferId: t.id,
      kind: 'initiated',
      at: t.initiatedAt,
      actor: t.initiatedBy,
      verb: 'initiated',
      object: `${KIND_LABEL[t.kind]} transfer to ${t.toOrg}`,
      color: 'var(--chart-2)',
      ref: t.reference ?? undefined,
    })
    if (t.countersignedAt) {
      const isSettled = t.state === 'settled'
      const isDispute = t.state === 'disputed'
      const isReject = t.state === 'rejected'
      events.push({
        transferId: t.id,
        kind: isSettled ? 'settled' : isDispute ? 'disputed' : isReject ? 'rejected' : 'countersigned',
        at: t.countersignedAt,
        actor: t.countersignedBy ?? 'recipient',
        verb: isSettled
          ? 'counter-signed and settled'
          : isDispute
            ? 'flagged as disputed'
            : isReject
              ? 'rejected'
              : 'counter-signed',
        object: t.productLabel,
        color: isSettled
          ? 'var(--color-accent)'
          : isDispute
            ? 'var(--status-danger-fg)'
            : 'var(--fg-faint)',
        ref: t.credentialId ?? undefined,
      })
    }
  }
  return events.sort((a, b) => b.at.localeCompare(a.at))
}

// ── helpers ──────────────────────────────────────────────────────────────

function formatRelative(iso: string): string {
  const d = new Date(iso)
  const ms = Date.now() - d.getTime()
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const day = Math.floor(h / 24)
  if (day < 14) return `${day}d ago`
  return iso.slice(0, 10)
}

function formatAbsolute(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

// ── styles ───────────────────────────────────────────────────────────────

const BOARD_CSS = `
.ot-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 980px) {
  .ot-board { grid-template-columns: 1fr; }
}

.ot-col {
  /* A lane, not a card: it sits on the page so the transfer cards inside
     read as the raised layer (obsidian ramp: page 0 → card 1). */
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-radius: var(--radius-lg);
  border: 1px solid var(--surface-divider);
  background: color-mix(in srgb, var(--obsidian-1) 40%, transparent);
}
.ot-col__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-col__head-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ot-col__icon {
  display: grid; place-items: center;
  width: 24px; height: 24px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  border: 1px solid var(--surface-border);
  flex-shrink: 0;
}
.ot-col__label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--fg-default);
}
.ot-col__hint {
  font-size: var(--text-xs);
  color: var(--fg-subtle);
  margin-top: 1px;
}
.ot-col__count {
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--fg-subtle);
  font-variant-numeric: tabular-nums;
}

.ot-col__list {
  list-style: none;
  margin: 0;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ot-col__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 12px;
  border: 1px dashed var(--surface-border);
  border-radius: var(--radius-md);
  font-size: var(--text-xs);
  color: var(--fg-subtle);
}

.ot-card {
  display: block;
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  cursor: pointer;
  transition: border-color var(--motion-fast) var(--ease-standard),
    background var(--motion-fast) var(--ease-standard);
}
.ot-card:hover { border-color: var(--surface-border-strong); background: var(--obsidian-2); }
.ot-card.is-open {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
}
.ot-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ot-card__kind {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  font-size: var(--text-xs);
  font-weight: 500;
  white-space: nowrap;
}
.ot-card__badge {
  display: grid; place-items: center;
  width: 22px; height: 22px;
  border-radius: var(--radius-pill);
  background: var(--status-danger-bg);
  color: var(--status-danger-fg);
}
.ot-card__product {
  margin-top: 8px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--fg-default);
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ot-card__chain {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  min-width: 0;
}
.ot-card__avatar {
  display: grid; place-items: center;
  width: 20px; height: 20px;
  border-radius: var(--radius-pill);
  background: var(--surface-recessed);
  border: 1px solid var(--surface-border);
  font-size: 10px;
  font-weight: 600;
  color: var(--fg-muted);
  flex-shrink: 0;
}
.ot-card__avatar--recipient {
  background: var(--status-info-bg);
  border-color: color-mix(in srgb, var(--status-info-fg) 32%, transparent);
  color: var(--status-info-fg);
}
.ot-card__chain-arrow { color: var(--fg-faint); display: inline-flex; }
.ot-card__recipient {
  font-size: var(--text-xs);
  color: var(--fg-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.ot-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--surface-divider);
  font-size: var(--text-xs);
  color: var(--fg-subtle);
}
.ot-card__time { display: inline-flex; align-items: center; gap: 4px; font-variant-numeric: tabular-nums; }
.ot-card__ref {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ot-board-empty {
  padding: 40px 24px;
  text-align: center;
  border: 1px dashed var(--surface-border);
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
}
.ot-board-empty__title { font-size: var(--text-sm); font-weight: 600; color: var(--fg-default); }
.ot-board-empty__sub { margin-top: 4px; font-size: var(--text-sm); color: var(--fg-subtle); }
`

const DRAWER_CSS = `
.ot-drawer {
  position: fixed;
  top: 0; right: 0; bottom: 0;
  z-index: 810;
  width: min(480px, 100vw);
  display: flex;
  flex-direction: column;
  background: var(--surface-raised);
  border-left: 1px solid var(--surface-border);
  box-shadow: var(--shadow-overlay);
  overflow-y: auto;
}
.ot-drawer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 16px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-drawer__head-block { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.ot-drawer__icon {
  display: grid; place-items: center;
  width: 32px; height: 32px;
  border-radius: var(--radius-md);
  flex-shrink: 0;
}
.ot-drawer__eyebrow { font-size: var(--text-xs); color: var(--fg-subtle); }
.ot-drawer__title {
  margin-top: 2px;
  font-size: var(--text-lg);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
  color: var(--fg-default);
}
.ot-drawer__close {
  display: grid; place-items: center;
  width: 30px; height: 30px;
  border-radius: var(--radius-md);
  color: var(--fg-subtle);
  flex-shrink: 0;
  transition: background var(--motion-fast) var(--ease-standard);
}
.ot-drawer__close:hover { background: var(--surface-hover); color: var(--fg-default); }

.ot-drawer__chain {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-drawer__chain-arrow { display: grid; place-items: center; color: var(--fg-faint); }
.ot-party {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
}
.ot-party.is-highlight { background: var(--surface-raised); }
.ot-party__avatar {
  display: grid; place-items: center;
  width: 24px; height: 24px;
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  border: 1px solid var(--surface-border);
  font-size: 11px;
  font-weight: 600;
  color: var(--fg-muted);
  flex-shrink: 0;
}
.ot-party.is-highlight .ot-party__avatar {
  background: var(--status-info-bg);
  border-color: color-mix(in srgb, var(--status-info-fg) 32%, transparent);
  color: var(--status-info-fg);
}
.ot-party__role { font-size: var(--text-xs); color: var(--fg-subtle); }
.ot-party__org {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--fg-default);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ot-party__did {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--fg-subtle);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.ot-drawer__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-drawer__cell { min-width: 0; }
.ot-drawer__cell-label { font-size: var(--text-xs); color: var(--fg-subtle); margin-bottom: 4px; }
.ot-drawer__cell-value {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--text-sm);
  color: var(--fg-default);
  min-width: 0;
  overflow-wrap: anywhere;
}
.ot-drawer__cell-value > .chip { align-self: flex-start; }
.ot-drawer__time { font-variant-numeric: tabular-nums; }
.ot-drawer__sub { font-size: var(--text-xs); color: var(--fg-subtle); }
.ot-drawer__mono {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--fg-muted);
  overflow-wrap: anywhere;
}
.ot-drawer__mono--break { word-break: break-all; }

.ot-drawer__vc,
.ot-drawer__note {
  padding: 16px 20px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-drawer__section-label {
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--fg-default);
  margin-bottom: 8px;
}
.ot-drawer__vc-row {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  gap: 8px;
  padding: 4px 0;
  font-size: var(--text-xs);
}
.ot-drawer__vc-key { color: var(--fg-subtle); }
.ot-drawer__note-body { font-size: var(--text-sm); line-height: 1.55; color: var(--fg-muted); }

.ot-drawer__actions {
  position: sticky;
  bottom: 0;
  margin-top: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid var(--surface-divider);
  background: var(--surface-raised);
}
.ot-drawer__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  color: var(--fg-default);
  transition: background var(--motion-fast) var(--ease-standard),
    border-color var(--motion-fast) var(--ease-standard);
}
.ot-drawer__btn:hover { background: var(--surface-hover); }
.ot-drawer__btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ot-drawer__btn--primary {
  background: var(--color-accent);
  border-color: transparent;
  color: var(--fg-on-accent);
}
.ot-drawer__btn--primary:hover { background: var(--color-accent); opacity: 0.92; }
.ot-drawer__btn--danger { margin-left: auto; color: var(--status-danger-fg); border-color: transparent; }
.ot-drawer__btn--danger:hover { background: var(--status-danger-bg); }
`

const ACTIVITY_CSS = `
.ot-activity { list-style: none; margin: 0; padding: 0; }
.ot-activity__item {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 10px 18px;
  border-top: 1px solid var(--surface-divider);
}
.ot-activity__item:first-child { border-top: 0; }
.ot-activity__pip {
  width: 6px; height: 6px;
  border-radius: 9999px;
  transform: translateY(-2px);
}
.ot-activity__line {
  font-size: var(--text-sm);
  line-height: 1.45;
  color: var(--fg-muted);
  overflow-wrap: anywhere;
}
.ot-activity__actor { color: var(--fg-default); font-weight: 500; }
.ot-activity__verb { color: var(--fg-subtle); }
.ot-activity__object { color: var(--fg-default); }
.ot-activity__meta {
  margin-top: 2px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--text-xs);
  color: var(--fg-subtle);
  font-variant-numeric: tabular-nums;
}
.ot-activity__meta code { font-family: var(--font-mono); font-size: 11px; }
.ot-activity__sep { color: var(--fg-faint); }
`
