'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Plug, ShieldCheck, X } from 'lucide-react'

import { CATEGORY_LABEL, type Integration } from './data'

interface Props {
  integration: Integration
  /** Optional trigger replacement; defaults to a "Configure" link button. */
  triggerLabel?: string
}

export function ConnectDialog({ integration, triggerLabel = 'Configure' }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(t)
  }, [copied])

  const open = () => dialogRef.current?.showModal()
  const close = () => dialogRef.current?.close()

  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s)
      setCopied(true)
    } catch {
      // ignore
    }
  }

  return (
    <>
      <button type="button" onClick={open} className="btn-ghost !h-8 !px-3 !text-[13px]">
        {triggerLabel}
      </button>

      <dialog
        ref={dialogRef}
        className="int-dlg"
        onClick={(e) => {
          if (e.target === dialogRef.current) close()
        }}
      >
        <div className="int-dlg__panel">
          <header className="int-dlg__head">
            <span className="int-dlg__head-icon">
              <Plug className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="int-dlg__category">{CATEGORY_LABEL[integration.category]}</p>
              <h2 className="int-dlg__title">{integration.name}</h2>
              <p className="int-dlg__sub">{integration.description}</p>
            </div>
            <button type="button" onClick={close} className="int-dlg__close" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </header>

          <section className="int-dlg__body">
            <div className="int-dlg__split">
              <div>
                <p className="int-dlg__h">Connection profile</p>
                {integration.fields.map((f) => (
                  <label key={f.key} className="int-dlg__field">
                    <span className="int-dlg__label">{f.label}</span>
                    <input
                      type={f.secret ? 'password' : 'text'}
                      defaultValue={f.value ?? ''}
                      placeholder={f.placeholder}
                      className="int-dlg__input"
                    />
                  </label>
                ))}

                <div className="int-dlg__webhook">
                  <p className="int-dlg__label">Inbound webhook URL</p>
                  <div className="int-dlg__copyrow">
                    <code>{integration.webhookUrl}</code>
                    <button
                      type="button"
                      onClick={() => copy(integration.webhookUrl)}
                      className="int-dlg__copybtn"
                      aria-label="Copy URL"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <aside className="int-dlg__side">
                <p className="int-dlg__h">Capabilities</p>
                <ul className="int-dlg__caps">
                  {integration.capabilities.map((c) => (
                    <li key={c}>
                      <ShieldCheck className="h-3 w-3 text-[var(--status-success-fg)]" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>

                <p className="int-dlg__h int-dlg__h--space">Standards</p>
                <div className="int-dlg__chips">
                  {integration.standards.map((s) => (
                    <span key={s} className="int-dlg__chip">
                      {s}
                    </span>
                  ))}
                </div>

                {integration.docsUrl && (
                  <a
                    href={integration.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="int-dlg__doclink"
                  >
                    Connector documentation
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </aside>
            </div>
          </section>

          <footer className="int-dlg__foot">
            <span className="int-dlg__foothint">
              <ShieldCheck className="inline h-3 w-3 align-text-top" /> Credentials are encrypted at
              rest with the tenant KMS key.
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={close} className="int-dlg__btn int-dlg__btn--ghost">
                Cancel
              </button>
              <button type="button" onClick={close} className="int-dlg__btn int-dlg__btn--primary">
                {integration.status === 'connected' ? 'Save changes' : 'Test & connect'}
              </button>
            </div>
          </footer>
        </div>
      </dialog>

      <style>{INT_DLG_CSS}</style>
    </>
  )
}

const INT_DLG_CSS = `
.int-dlg { margin: auto; border: 0; padding: 0; background: transparent; max-width: min(720px, 92vw); width: 100%; border-radius: var(--radius-lg); }
.int-dlg::backdrop { background: var(--surface-overlay); }
.int-dlg[open] { animation: int-dlg-in 180ms var(--ease-standard); }
@keyframes int-dlg-in {
  from { opacity: 0; transform: translateY(4px); }
  to   { opacity: 1; transform: translateY(0); }
}

.int-dlg__panel {
  background: var(--surface-raised);
  border-radius: var(--radius-lg);
  border: 1px solid var(--surface-border);
  box-shadow: var(--shadow-overlay);
  overflow: hidden;
}
.int-dlg__head {
  display: flex; align-items: flex-start; gap: 12px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--surface-divider);
}
.int-dlg__head-icon {
  display: grid; place-items: center;
  width: 36px; height: 36px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
  color: var(--fg-muted);
}
.int-dlg__category { font-size: var(--text-xs); color: var(--fg-subtle); }
.int-dlg__title {
  margin-top: 1px;
  font-family: var(--font-display);
  font-size: 17px; font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--fg-default);
}
.int-dlg__sub { margin-top: 4px; font-size: var(--text-sm); color: var(--fg-muted); line-height: 1.5; }
.int-dlg__close {
  display: grid; place-items: center;
  width: 30px; height: 30px;
  border-radius: var(--radius-md);
  color: var(--fg-subtle);
}
.int-dlg__close:hover { background: var(--surface-hover); color: var(--fg-default); }

.int-dlg__body { padding: 16px 20px 6px; }
.int-dlg__split { display: grid; grid-template-columns: 1fr; gap: 20px; }
@media (min-width: 720px) { .int-dlg__split { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 24px; } }

.int-dlg__h { font-size: var(--text-sm); font-weight: 600; color: var(--fg-default); margin-bottom: 10px; }
.int-dlg__h--space { margin-top: 16px; }

.int-dlg__field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
.int-dlg__label { font-size: var(--text-xs); font-weight: 500; color: var(--fg-subtle); }
.int-dlg__input {
  height: 34px; padding: 0 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  font-size: var(--text-sm); color: var(--fg-default);
  outline: none;
  transition: border-color var(--motion-fast) var(--ease-standard), box-shadow var(--motion-fast) var(--ease-standard);
}
.int-dlg__input:focus { border-color: var(--color-accent); box-shadow: 0 0 0 3px var(--color-accent-soft); outline: none; }

.int-dlg__webhook { margin-top: 14px; }
.int-dlg__copyrow {
  display: flex; align-items: stretch;
  margin-top: 4px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
  overflow: hidden;
}
.int-dlg__copyrow code {
  flex: 1;
  padding: 8px 10px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--fg-default);
  white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}
.int-dlg__copybtn {
  display: grid; place-items: center;
  width: 36px;
  border-left: 1px solid var(--surface-border);
  background: var(--surface-raised);
  color: var(--fg-muted);
}
.int-dlg__copybtn:hover { background: var(--surface-hover); color: var(--fg-default); }

.int-dlg__side {
  background: var(--surface-recessed);
  border: 1px solid var(--surface-divider);
  border-radius: var(--radius-md);
  padding: 14px 16px;
}
.int-dlg__caps { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
.int-dlg__caps li { display: flex; align-items: center; gap: 6px; font-size: var(--text-xs); color: var(--fg-default); }

.int-dlg__chips { display: flex; flex-wrap: wrap; gap: 6px; }
.int-dlg__chip {
  display: inline-flex; align-items: center;
  height: 20px; padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--status-neutral-bg);
  font-size: 11px;
  color: var(--status-neutral-fg);
}
.int-dlg__doclink {
  margin-top: 14px;
  display: inline-flex; align-items: center; gap: 5px;
  font-size: var(--text-xs); font-weight: 500;
  color: var(--color-accent);
}
.int-dlg__doclink:hover { text-decoration: underline; }

.int-dlg__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--surface-divider);
}
.int-dlg__foothint { font-size: var(--text-xs); color: var(--fg-subtle); }
.int-dlg__btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 34px; padding: 0 14px;
  border-radius: var(--radius-md);
  font-size: var(--text-sm); font-weight: 550;
  transition: background var(--motion-fast) var(--ease-standard);
}
.int-dlg__btn--primary { background: var(--color-accent); color: var(--fg-on-accent); }
.int-dlg__btn--primary:hover { filter: brightness(0.94); }
.int-dlg__btn--ghost { border: 1px solid var(--surface-border); background: var(--surface-raised); color: var(--fg-default); }
.int-dlg__btn--ghost:hover { background: var(--surface-hover); }
`
