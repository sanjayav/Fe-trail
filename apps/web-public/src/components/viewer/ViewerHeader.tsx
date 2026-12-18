import Link from 'next/link'

import type { ViewerDpp } from '@/lib/dpp-client'
import { AUDIENCES } from '@/lib/audience'
import type { DemoAudience } from '@dpp/ui'

const SHORT: Record<DemoAudience, string> = {
  public: 'Public',
  customer: 'Customer',
  verifier: 'Verifier',
  authority: 'Authority',
}

/**
 * Slim sticky top bar (VolTrail pattern): brand left, audience switch in the
 * middle, Download + Verify right. Server-rendered: audience tabs are links
 * (?view=), the download menu is a native <details>, Verify jumps to the
 * passport's integrity block. No JavaScript needed for any of it.
 */
export function ViewerHeader({ dpp, upiPath }: { dpp: ViewerDpp; upiPath: string }) {
  const active = dpp.audience
  const exportBase = `/api/demo-export/${encodeURIComponent(upiPath)}`

  return (
    <>
      <style>{CSS}</style>
      <header className="vh">
        <div className="vh-inner">
          <Link href={`/dpp/${upiPath}`} className="vh-brand" aria-label="Hindustan Zinc product passport">
            <span className="vh-mark" aria-hidden>
              <svg viewBox="0 0 32 32" width="30" height="30">
                <path
                  d="M16 2.5 L27.5 9 L27.5 23 L16 29.5 L4.5 23 L4.5 9 Z"
                  style={{ fill: 'var(--obsidian-3)', stroke: 'var(--surface-border-strong)' }}
                  strokeWidth="1"
                />
                <path
                  d="M9 19 L13.2 16.6 L16 18 L18.8 16.6 L23 19"
                  style={{ stroke: 'var(--color-trail-amber)' }}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M11 13.5 h10"
                  style={{ stroke: 'var(--fg-muted)' }}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="vh-brand-text">
              <span className="vh-brand-name">Hindustan Zinc</span>
              <span className="vh-brand-sub">Product passport</span>
            </span>
          </Link>

          <nav className="vh-aud vh-aud--wide" aria-label="Viewing as">
            {AUDIENCES.map((aud) => (
              <AudienceLink key={aud} aud={aud} active={aud === active} upiPath={upiPath} />
            ))}
          </nav>

          <div className="vh-actions">
            <details className="vh-menu">
              <summary aria-label="Download">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
                  <path
                    d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="vh-hide-sm">Download</span>
              </summary>
              <div className="vh-menu-pop" role="menu">
                <a role="menuitem" href={`/api/dpp-pdf/${upiPath}`}>
                  <span>Passport PDF</span>
                  <small>Archival A4 document</small>
                </a>
                <a role="menuitem" href={`${exportBase}/dpp.json`}>
                  <span>Passport JSON</span>
                  <small>Chem-X dpp/v1.0.0</small>
                </a>
                <a role="menuitem" href={`${exportBase}/credential.vc.json`}>
                  <span>Verifiable Credential</span>
                  <small>W3C VC 2.0</small>
                </a>
                <a role="menuitem" href={`${exportBase}/qr.svg`}>
                  <span>QR code</span>
                  <small>GS1 Digital Link · SVG</small>
                </a>
              </div>
            </details>
            <a className="vh-verify" href="#verify">
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
                <path
                  d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="m9 12 2 2 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Verify</span>
            </a>
          </div>
        </div>

        <nav className="vh-aud vh-aud--narrow" aria-label="Viewing as">
          {AUDIENCES.map((aud) => (
            <AudienceLink key={aud} aud={aud} active={aud === active} upiPath={upiPath} />
          ))}
        </nav>
      </header>
    </>
  )
}

function AudienceLink({
  aud,
  active,
  upiPath,
}: {
  aud: DemoAudience
  active: boolean
  upiPath: string
}) {
  return (
    <Link
      href={{ pathname: `/dpp/${upiPath}`, query: aud === 'public' ? {} : { view: aud } }}
      className="vh-aud-link"
      aria-current={active ? 'page' : undefined}
      scroll={false}
    >
      {SHORT[aud]}
    </Link>
  )
}

const CSS = `
.vh {
  position: sticky; top: 0; z-index: 40;
  background: var(--glass-bg);
  backdrop-filter: saturate(140%) var(--glass-blur);
  -webkit-backdrop-filter: saturate(140%) var(--glass-blur);
  border-bottom: 1px solid var(--surface-divider);
}
.vh-inner {
  max-width: 1080px; margin: 0 auto; padding: 0 24px;
  height: 60px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
}
.vh :focus-visible { outline: none; box-shadow: var(--shadow-focus); }
.vh-brand { display: flex; align-items: center; gap: 10px; min-width: 0; border-radius: var(--radius-md); }
.vh-mark { display: grid; flex-shrink: 0; }
.vh-brand-text { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
.vh-brand-name { font-family: var(--font-display); font-size: 15px; font-weight: 600; color: var(--fg-headline); white-space: nowrap; }
.vh-brand-sub { font-size: 11.5px; color: var(--fg-subtle); white-space: nowrap; }

.vh-aud {
  display: inline-flex; gap: 2px; padding: 3px;
  border-radius: 10px; background: var(--obsidian-1);
  border: 1px solid var(--surface-border);
}
.vh-aud-link {
  display: inline-flex; align-items: center; justify-content: center; height: 28px; padding: 0 12px;
  border-radius: 7px; font-size: 12.5px; font-weight: 600;
  color: var(--fg-subtle); white-space: nowrap;
  transition: color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.vh-aud-link:hover { color: var(--fg-default); }
.vh-aud-link[aria-current='page'] { background: var(--obsidian-4); color: var(--fg-headline); }
.vh-aud--narrow { display: none; }

.vh-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.vh-verify, .vh-menu > summary {
  display: inline-flex; align-items: center; gap: 7px;
  height: 34px; padding: 0 12px; border-radius: 9px;
  font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
  transition: background var(--motion-fast) var(--ease-standard), color var(--motion-fast) var(--ease-standard);
}
.vh-verify { background: var(--color-accent); color: var(--fg-on-accent); }
.vh-verify:hover { background: var(--color-accent-hover); }
.vh-menu { position: relative; }
.vh-menu > summary { list-style: none; color: var(--fg-muted); }
.vh-menu > summary::-webkit-details-marker { display: none; }
.vh-menu > summary:hover, .vh-menu[open] > summary { color: var(--fg-default); background: var(--surface-hover); }
.vh-menu-pop {
  position: absolute; right: 0; top: calc(100% + 8px); z-index: 50;
  min-width: 248px; padding: 6px;
  border-radius: var(--radius-lg); background: var(--obsidian-2);
  border: 1px solid var(--surface-border-strong);
  box-shadow: var(--shadow-popover);
}
.vh-menu-pop a {
  display: flex; flex-direction: column; gap: 1px;
  padding: 9px 10px; border-radius: var(--radius-md); color: var(--fg-default);
}
.vh-menu-pop a:hover { background: var(--surface-hover); }
.vh-menu-pop span { font-size: 13px; font-weight: 600; }
.vh-menu-pop small { font-size: 11.5px; color: var(--fg-subtle); }

@media (max-width: 860px) {
  .vh-aud--wide { display: none; }
  .vh-aud--narrow { display: flex; margin: 0 16px 10px; }
  .vh-aud--narrow .vh-aud-link { flex: 1; padding: 0 6px; }
  .vh-inner { padding: 0 16px; height: 56px; }
}
@media (max-width: 480px) {
  .vh-hide-sm { display: none; }
  .vh-menu > summary { padding: 0 10px; }
}
`
