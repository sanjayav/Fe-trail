'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { Send, ShieldCheck, UserPlus, X } from 'lucide-react'

import { ROLE_PROFILES, type TenantRole } from '@/lib/rbac'

import { inviteMemberAction } from './actions'

interface Props {
  /** Roles the current user is allowed to grant (filtered by `canManage`). */
  grantableRoles: TenantRole[]
  /** Used as the form's hint copy. */
  myEmail: string
}

/** Native <dialog>-driven invite modal. Renders the trigger button itself
 *  so the parent server component just drops it into the action bar. */
export function InviteMemberDialog({ grantableRoles, myEmail }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [selectedRole, setSelectedRole] = useState<TenantRole>(grantableRoles[0] ?? 'dpp_operator')

  useEffect(() => {
    // Auto-dismiss the success toast after a moment.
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
    startTransition(async () => {
      const result = await inviteMemberAction(fd)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSuccess(`Invitation sent to ${result.email}`)
      ;(e.target as HTMLFormElement).reset()
      setSelectedRole(grantableRoles[0] ?? 'dpp_operator')
      close()
    })
  }

  const roleProfile = ROLE_PROFILES[selectedRole]

  return (
    <>
      <button type="button" onClick={open} className="btn-primary">
        <UserPlus className="h-3.5 w-3.5" /> Invite member
      </button>

      {success && (
        <div className="invite-dlg__toast" role="status" aria-live="polite">
          <ShieldCheck className="h-4 w-4 text-[var(--status-success-fg)]" />
          <span>{success}</span>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="invite-dlg"
        onClick={(e) => {
          // Click on the backdrop closes; click inside the panel doesn't.
          if (e.target === dialogRef.current) close()
        }}
        onClose={() => {
          setError(null)
        }}
      >
        <div className="invite-dlg__panel">
          <header className="invite-dlg__head">
            <div className="min-w-0 flex-1">
              <h2 className="invite-dlg__title">Invite a team member</h2>
              <p className="invite-dlg__sub">
                They&apos;ll get a single-use sign-in link via email. MFA is enforced on first
                login.
              </p>
            </div>
            <button type="button" onClick={close} className="invite-dlg__close" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </header>

          <form className="invite-dlg__form" onSubmit={onSubmit}>
            <label className="invite-dlg__field">
              <span className="invite-dlg__label">Email</span>
              <input
                type="email"
                name="email"
                required
                autoFocus
                placeholder="colleague@vedanta.co.in"
                className="invite-dlg__input"
              />
            </label>

            <label className="invite-dlg__field">
              <span className="invite-dlg__label">Display name (optional)</span>
              <input
                type="text"
                name="name"
                placeholder="Full name"
                className="invite-dlg__input"
              />
            </label>

            <fieldset className="invite-dlg__roles">
              <legend className="invite-dlg__label">Role</legend>
              <div className="invite-dlg__role-grid">
                {grantableRoles.map((r) => {
                  const p = ROLE_PROFILES[r]
                  const checked = selectedRole === r
                  return (
                    <label
                      key={r}
                      className={`invite-dlg__role${checked ? ' invite-dlg__role--checked' : ''}`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={r}
                        checked={checked}
                        onChange={() => setSelectedRole(r)}
                      />
                      <span className={`invite-dlg__role-glyph invite-dlg__role-glyph--${p.tone}`}>
                        {p.glyph}
                      </span>
                      <span className="invite-dlg__role-text">
                        <span className="invite-dlg__role-name">{p.label}</span>
                        <span className="invite-dlg__role-summary">{p.shortLabel}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="invite-dlg__permpreview">
              <p className="invite-dlg__permpreview-label">Will be granted</p>
              <p className="invite-dlg__permpreview-detail">{roleProfile.summary}</p>
            </div>

            {error && (
              <div className="invite-dlg__error" role="alert">
                {error}
              </div>
            )}

            <footer className="invite-dlg__foot">
              <span className="invite-dlg__hint">
                <ShieldCheck className="inline h-3 w-3 align-text-top" /> Sent from {myEmail}
              </span>
              <div className="invite-dlg__foot-actions">
                <button
                  type="button"
                  onClick={close}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="btn-primary"
                >
                  <Send className="h-3.5 w-3.5" />
                  {pending ? 'Sending…' : 'Send invitation'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </dialog>

      <style>{DIALOG_CSS}</style>
    </>
  )
}

const DIALOG_CSS = `
.invite-dlg__toast {
  position: fixed;
  top: 72px;
  right: 24px;
  display: flex; align-items: center; gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  border: 1px solid var(--surface-border);
  box-shadow: var(--shadow-popover);
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--fg-default);
  z-index: 60;
}

.invite-dlg {
  margin: auto;
  border: 0;
  padding: 0;
  background: transparent;
  max-width: min(520px, 94vw);
  width: 100%;
  border-radius: var(--radius-xl);
}
.invite-dlg::backdrop { background: var(--surface-overlay); }
.invite-dlg[open] { animation: invite-dlg-in var(--motion-fast) var(--ease-decelerate); }
@keyframes invite-dlg-in { from { opacity: 0; } to { opacity: 1; } }

.invite-dlg__panel {
  background: var(--surface-raised);
  border-radius: var(--radius-xl);
  border: 1px solid var(--surface-border);
  box-shadow: var(--shadow-overlay);
  overflow: hidden;
}

.invite-dlg__head {
  display: flex; align-items: flex-start; gap: 12px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--surface-divider);
}
.invite-dlg__head-icon { display: none; }
.invite-dlg__title {
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--fg-default);
  letter-spacing: -0.01em;
}
.invite-dlg__sub {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--fg-subtle);
  line-height: 1.5;
}
.invite-dlg__close {
  display: grid; place-items: center;
  width: 30px; height: 30px;
  border-radius: var(--radius-md);
  color: var(--fg-subtle);
  transition: background var(--motion-fast), color var(--motion-fast);
}
.invite-dlg__close:hover { background: var(--surface-hover); color: var(--fg-default); }
.invite-dlg__close:focus-visible { box-shadow: var(--shadow-focus); outline: none; }

.invite-dlg__form {
  padding: 18px 20px 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.invite-dlg__field { display: flex; flex-direction: column; gap: 6px; }
.invite-dlg__label {
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--fg-default);
  padding: 0;
}
.invite-dlg__input {
  height: 36px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  font-size: var(--text-sm);
  color: var(--fg-default);
  outline: none;
  transition: border-color var(--motion-fast), box-shadow var(--motion-fast);
}
.invite-dlg__input::placeholder { color: var(--fg-faint); }
.invite-dlg__input:hover { border-color: var(--surface-border-strong); }
.invite-dlg__input:focus-visible { border-color: var(--color-accent); box-shadow: 0 0 0 3px var(--color-accent-soft); outline: none; }

.invite-dlg__roles { border: 0; padding: 0; margin: 0; }
.invite-dlg__role-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 6px;
  margin-top: 6px;
}
.invite-dlg__role {
  position: relative;
  display: flex; align-items: center; gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  cursor: pointer;
  transition: border-color var(--motion-fast), background var(--motion-fast);
}
.invite-dlg__role:hover { background: var(--surface-hover); }
.invite-dlg__role input { position: absolute; opacity: 0; pointer-events: none; }
.invite-dlg__role:has(input:focus-visible) { box-shadow: var(--shadow-focus); }
.invite-dlg__role--checked {
  border-color: var(--color-accent);
  background: var(--surface-selected);
}
.invite-dlg__role--checked:hover { background: var(--surface-selected); }
.invite-dlg__role-glyph {
  display: grid; place-items: center;
  width: 24px; height: 24px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  flex-shrink: 0;
  background: var(--status-neutral-bg);
  color: var(--status-neutral-fg);
}
.invite-dlg__role--checked .invite-dlg__role-glyph { background: var(--surface-raised); color: var(--color-accent); }
.invite-dlg__role-text { display: flex; flex-direction: column; min-width: 0; }
.invite-dlg__role-name { font-size: var(--text-sm); font-weight: 500; color: var(--fg-default); }
.invite-dlg__role-summary { font-size: var(--text-xs); color: var(--fg-subtle); }

.invite-dlg__permpreview {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--surface-recessed);
  border: 1px solid var(--surface-divider);
}
.invite-dlg__permpreview-label { font-size: var(--text-xs); font-weight: 500; color: var(--fg-subtle); }
.invite-dlg__permpreview-detail {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--fg-default);
  line-height: 1.5;
}

.invite-dlg__error {
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--status-danger-bg);
  color: var(--status-danger-fg);
  font-size: var(--text-sm);
}

.invite-dlg__foot {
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
.invite-dlg__hint { font-size: var(--text-xs); color: var(--fg-subtle); }
.invite-dlg__foot-actions { display: flex; gap: 8px; }
`
