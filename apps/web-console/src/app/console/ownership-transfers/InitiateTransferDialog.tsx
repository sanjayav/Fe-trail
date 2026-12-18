'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { ArrowRightLeft, Recycle, Send, ShieldCheck, Truck, X } from 'lucide-react'

import { initiateTransferAction } from './actions'
import type { TransferKind } from './store'

interface PassportOption {
  upi: string
  label: string
}

interface Props {
  passports: PassportOption[]
  myEmail: string
}

const KIND_OPTIONS: {
  id: TransferKind
  label: string
  glyph: React.ReactNode
  description: string
}[] = [
  {
    id: 'ownership',
    label: 'Ownership',
    glyph: <ArrowRightLeft className="h-4 w-4" />,
    description: 'Sale or change of legal owner. Issues a Verifiable Credential to the buyer.',
  },
  {
    id: 'custody',
    label: 'Custody',
    glyph: <Truck className="h-4 w-4" />,
    description: 'Logistics handover. Tracks chain of custody without changing ownership.',
  },
  {
    id: 'end_of_life',
    label: 'End of life',
    glyph: <Recycle className="h-4 w-4" />,
    description: 'Hand-off to an accredited recycler. Closes the passport circularity loop.',
  },
]

export function InitiateTransferDialog({ passports, myEmail }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [kind, setKind] = useState<TransferKind>('ownership')
  const [selectedUpi, setSelectedUpi] = useState<string>(passports[0]?.upi ?? '')

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(null), 4000)
    return () => clearTimeout(t)
  }, [success])

  const open = () => {
    setError(null)
    setSuccess(null)
    dialogRef.current?.showModal()
  }
  const close = () => dialogRef.current?.close()

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    const selected = passports.find((p) => p.upi === fd.get('passportUpi'))
    if (selected) fd.set('productLabel', selected.label)
    startTransition(async () => {
      const result = await initiateTransferAction(fd)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSuccess(`Transfer ${result.id} initiated · pending countersign.`)
      ;(e.target as HTMLFormElement).reset()
      setKind('ownership')
      setSelectedUpi(passports[0]?.upi ?? '')
      close()
    })
  }

  return (
    <>
      <button type="button" onClick={open} className="btn-primary">
        <ArrowRightLeft className="h-3.5 w-3.5" /> Initiate transfer
      </button>

      {success && (
        <div className="ot-dlg__toast" role="status" aria-live="polite">
          <ShieldCheck className="h-4 w-4 text-[var(--status-success-fg)]" />
          <span>{success}</span>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="ot-dlg"
        onClick={(e) => {
          if (e.target === dialogRef.current) close()
        }}
      >
        <div className="ot-dlg__panel">
          <header className="ot-dlg__head">
            <div className="min-w-0 flex-1">
              <h2 className="ot-dlg__title">Initiate transfer</h2>
              <p className="ot-dlg__sub">
                Issues a signed transfer envelope to the recipient. They countersign with their DID
                key to settle.
              </p>
            </div>
            <button type="button" onClick={close} className="ot-dlg__close" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </header>

          <form className="ot-dlg__form" onSubmit={onSubmit}>
            <fieldset className="ot-dlg__kinds">
              <legend className="ot-dlg__label">Transfer kind</legend>
              <div className="ot-dlg__kind-grid">
                {KIND_OPTIONS.map((k) => {
                  const checked = kind === k.id
                  return (
                    <label
                      key={k.id}
                      className={`ot-dlg__kind${checked ? ' ot-dlg__kind--checked' : ''}`}
                    >
                      <input
                        type="radio"
                        name="kind"
                        value={k.id}
                        checked={checked}
                        onChange={() => setKind(k.id)}
                      />
                      <span className={`ot-dlg__kind-glyph ot-dlg__kind-glyph--${k.id}`}>
                        {k.glyph}
                      </span>
                      <span className="ot-dlg__kind-text">
                        <span className="ot-dlg__kind-name">{k.label}</span>
                        <span className="ot-dlg__kind-summary">{k.description}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <label className="ot-dlg__field">
              <span className="ot-dlg__label">Passport (cast UPI)</span>
              <select
                name="passportUpi"
                required
                value={selectedUpi}
                onChange={(e) => setSelectedUpi(e.target.value)}
                className="ot-dlg__input ot-dlg__select"
              >
                {passports.length === 0 && <option value="">No passports available</option>}
                {passports.map((p) => (
                  <option key={p.upi} value={p.upi}>
                    {p.label} · {p.upi.split('/').filter(Boolean).slice(-2).join('/')}
                  </option>
                ))}
              </select>
            </label>

            <div className="ot-dlg__row">
              <label className="ot-dlg__field">
                <span className="ot-dlg__label">Recipient organisation</span>
                <input
                  type="text"
                  name="toOrg"
                  required
                  placeholder="Tata Steel · Jamshedpur Galvanising"
                  className="ot-dlg__input"
                />
              </label>
              <label className="ot-dlg__field">
                <span className="ot-dlg__label">Recipient DID</span>
                <input
                  type="text"
                  name="toDid"
                  required
                  placeholder="did:web:tatasteel.com:procurement"
                  className="ot-dlg__input ot-dlg__input--mono"
                />
                <span className="ot-dlg__help">The recipient countersigns with this DID&apos;s key.</span>
              </label>
            </div>

            <div className="ot-dlg__row">
              <label className="ot-dlg__field">
                <span className="ot-dlg__label">Reference</span>
                <input
                  type="text"
                  name="reference"
                  placeholder="PO-TATA-2026-0418"
                  className="ot-dlg__input"
                />
                <span className="ot-dlg__help">Purchase order, bill of lading or manifest number.</span>
              </label>
              <label className="ot-dlg__field">
                <span className="ot-dlg__label">Issuer organisation</span>
                <input
                  type="text"
                  name="fromOrg"
                  defaultValue="HZL Commercial Operations"
                  className="ot-dlg__input"
                />
              </label>
            </div>

            <label className="ot-dlg__field">
              <span className="ot-dlg__label">
                Note <span className="ot-dlg__optional">optional</span>
              </span>
              <textarea
                name="note"
                rows={2}
                placeholder="Q2 contract delivery #4 · 24t to Jamshedpur."
                className="ot-dlg__input ot-dlg__textarea"
              />
            </label>

            {error && (
              <div className="ot-dlg__error" role="alert">
                {error}
              </div>
            )}

            <footer className="ot-dlg__foot">
              <span className="ot-dlg__hint">
                <ShieldCheck className="inline h-3 w-3 align-text-top" /> Signed by {myEmail} ·
                Ed25519
              </span>
              <div className="ot-dlg__foot-actions">
                <button type="button" onClick={close} className="ot-dlg__btn ot-dlg__btn--ghost">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="ot-dlg__btn ot-dlg__btn--primary"
                >
                  <Send className="h-3.5 w-3.5" />
                  {pending ? 'Issuing…' : 'Sign and send'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </dialog>

      <style>{OT_DIALOG_CSS}</style>
    </>
  )
}

const OT_DIALOG_CSS = `
.ot-dlg__toast {
  position: fixed;
  top: 72px; right: 24px;
  display: flex; align-items: center; gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  border: 1px solid var(--surface-border);
  box-shadow: var(--shadow-popover);
  font-size: var(--text-sm); font-weight: 500;
  color: var(--fg-default);
  z-index: 60;
}

.ot-dlg {
  border: 0; padding: 0; background: transparent;
  max-width: min(600px, 92vw);
  width: 100%;
  margin: auto;
}
.ot-dlg::backdrop { background: var(--surface-overlay); }
.ot-dlg[open] { animation: ot-dlg-in var(--motion-fast) var(--ease-standard); }
@keyframes ot-dlg-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}

.ot-dlg__panel {
  background: var(--surface-raised);
  border-radius: var(--radius-xl);
  border: 1px solid var(--surface-border);
  box-shadow: var(--shadow-overlay);
  overflow: hidden;
}
.ot-dlg__head {
  display: flex; align-items: flex-start; gap: 12px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--surface-divider);
}
.ot-dlg__title {
  font-size: var(--text-lg); font-weight: 600;
  color: var(--fg-default);
  letter-spacing: -0.01em;
}
.ot-dlg__sub { margin-top: 2px; font-size: var(--text-sm); color: var(--fg-subtle); line-height: 1.5; }
.ot-dlg__close {
  display: grid; place-items: center;
  width: 30px; height: 30px;
  border-radius: var(--radius-md);
  color: var(--fg-subtle);
  flex-shrink: 0;
}
.ot-dlg__close:hover { background: var(--surface-hover); color: var(--fg-default); }

.ot-dlg__form {
  padding: 16px 20px 0;
  display: flex; flex-direction: column; gap: 14px;
}
.ot-dlg__field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ot-dlg__row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 600px) { .ot-dlg__row { grid-template-columns: 1fr; } }
.ot-dlg__label {
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--fg-muted);
}
.ot-dlg__optional { font-weight: 400; color: var(--fg-subtle); }
.ot-dlg__help { font-size: var(--text-xs); color: var(--fg-subtle); line-height: 1.4; }
.ot-dlg__input {
  height: 34px; padding: 0 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  font-size: var(--text-sm); color: var(--fg-default);
  outline: none;
  transition: border-color var(--motion-fast) var(--ease-standard), box-shadow var(--motion-fast) var(--ease-standard);
  width: 100%;
}
.ot-dlg__input::placeholder { color: var(--fg-faint); }
.ot-dlg__input:hover { border-color: var(--surface-border-strong); }
.ot-dlg__input:focus-visible {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 3px var(--color-accent-soft);
  outline: none;
}
.ot-dlg__input--mono { font-family: var(--font-mono); font-size: 12px; }
.ot-dlg__textarea { height: auto; padding: 8px 10px; font-family: var(--font-body); resize: vertical; min-height: 60px; line-height: 1.5; }
.ot-dlg__select { cursor: pointer; }

.ot-dlg__kinds { border: 0; padding: 0; margin: 0; }
.ot-dlg__kind-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
  margin-top: 6px;
}
@media (min-width: 600px) { .ot-dlg__kind-grid { grid-template-columns: 1fr 1fr 1fr; } }
.ot-dlg__kind {
  position: relative;
  display: flex; align-items: flex-start; gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  cursor: pointer;
  transition: border-color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.ot-dlg__kind:hover { border-color: var(--surface-border-strong); }
.ot-dlg__kind:focus-within { box-shadow: var(--shadow-focus); }
.ot-dlg__kind input { position: absolute; opacity: 0; pointer-events: none; }
.ot-dlg__kind--checked {
  border-color: var(--color-accent);
  background: var(--surface-selected);
  box-shadow: inset 0 0 0 1px var(--color-accent);
}
.ot-dlg__kind-glyph {
  display: grid; place-items: center;
  width: 26px; height: 26px;
  border-radius: var(--radius-md);
  flex-shrink: 0;
}
.ot-dlg__kind-glyph--ownership { background: var(--status-info-bg); color: var(--status-info-fg); }
.ot-dlg__kind-glyph--custody { background: var(--status-warn-bg); color: var(--status-warn-fg); }
.ot-dlg__kind-glyph--end_of_life { background: var(--status-success-bg); color: var(--status-success-fg); }
.ot-dlg__kind-text { display: flex; flex-direction: column; min-width: 0; }
.ot-dlg__kind-name { font-size: var(--text-sm); font-weight: 600; color: var(--fg-default); }
.ot-dlg__kind-summary { font-size: var(--text-xs); color: var(--fg-subtle); margin-top: 2px; line-height: 1.45; }

.ot-dlg__error {
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--status-danger-bg);
  color: var(--status-danger-fg);
  font-size: var(--text-sm);
}

.ot-dlg__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 20px;
  margin: 2px -20px 0;
  border-top: 1px solid var(--surface-divider);
  background: var(--surface-recessed);
}
.ot-dlg__hint { font-size: var(--text-xs); color: var(--fg-subtle); }
.ot-dlg__foot-actions { display: flex; gap: 8px; }
.ot-dlg__btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 34px; padding: 0 14px;
  border-radius: var(--radius-md);
  font-size: var(--text-sm); font-weight: 550;
  transition: background var(--motion-fast) var(--ease-standard), opacity var(--motion-fast) var(--ease-standard);
}
.ot-dlg__btn--primary {
  background: var(--color-accent);
  color: var(--fg-on-accent);
  border: 1px solid transparent;
}
.ot-dlg__btn--primary:disabled { opacity: 0.5; cursor: not-allowed; }
.ot-dlg__btn--primary:hover { opacity: 0.92; }
.ot-dlg__btn--ghost { border: 1px solid var(--surface-border); background: var(--surface-raised); color: var(--fg-default); }
.ot-dlg__btn--ghost:hover { background: var(--surface-hover); }
`
