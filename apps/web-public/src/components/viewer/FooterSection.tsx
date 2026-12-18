import QRCode from 'qrcode'

import type { ViewerDpp } from '@/lib/dpp-client'

/**
 * Viewer footer (VolTrail pattern): "Powered by C6 Trail" left, standards
 * line + QR right. The QR is a server-rendered SVG so it paints without JS.
 * It targets the archival PDF (same rule as the printed label): scanning
 * hands the reader a self-contained passport document.
 */
export async function FooterSection({ dpp }: { dpp: ViewerDpp }) {
  const producer = dpp.dpp.producer as { legalName?: string; bpnl?: string } | undefined
  const materialId = dpp.dpp.materialId as { resolverUrl?: string; uuid?: string } | undefined
  const legalName = producer?.legalName ?? 'Hindustan Zinc Limited'
  const bpnl = producer?.bpnl
  const uuid = materialId?.uuid ?? dpp.upi.split('/').pop()

  const digitalLink =
    materialId?.resolverUrl ??
    (bpnl && uuid
      ? `https://passport.hzlindia.com/dpp/${bpnl}/${uuid}`
      : `https://passport.hzlindia.com/dpp/${dpp.upi}`)
  const qrTarget = digitalLink.replace(/\/dpp\//, '/api/dpp-pdf/')
  // Dark modules on a light tile is the scanning contract for QR codes. The
  // light colour is transparent so the tile (a light token, see CSS) shows.
  const qrSvg = await QRCode.toString(qrTarget, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#00000000' },
  })

  return (
    <footer className="vf">
      <style>{CSS}</style>
      <div className="vf-inner">
        <div className="vf-brand">
          <span className="vf-mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="32" height="32">
              <rect x="1" y="1" width="30" height="30" rx="9" style={{ fill: 'var(--color-accent-soft)', stroke: 'var(--surface-border)' }} />
              <path
                d="M8 21 L12.5 14 L16 18 L19.5 11 L24 16"
                fill="none"
                style={{ stroke: 'var(--color-accent)' }}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div>
            <p className="vf-powered">Powered by C6 Trail</p>
            <p className="vf-for">
              for {legalName} · Vedanta Group
            </p>
          </div>
        </div>

        <div className="vf-right">
          <div className="vf-std">
            <p className="vf-label">Scan to verify</p>
            <p>Chem-X v1.0 · EF 3.1 · CX-0010 · W3C VC 2.0</p>
            <p>ISO 14067 · ESPR Annex III</p>
          </div>
          <div
            className="vf-qr"
            role="img"
            aria-label="QR code for the archival PDF of this passport"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>
      </div>
      <div className="vf-legal">
        <p>
          © {legalName}. Passport data is issued by the producer and verifiable through its did:web
          document.
        </p>
      </div>
    </footer>
  )
}

const CSS = `
.vf { margin-top: 56px; }
.vf p { margin: 0; }
.vf-inner {
  width: calc(100% - 48px); max-width: 1032px; margin: 0 auto; padding: 32px 0 24px;
  border-top: 1px solid var(--surface-border);
  display: flex; align-items: center; justify-content: space-between; gap: 24px;
}
.vf-brand { display: flex; align-items: center; gap: 12px; }
.vf-mark { display: grid; flex-shrink: 0; }
.vf-powered { font-family: var(--font-display); font-size: 15px; font-weight: 600; color: var(--fg-headline); }
.vf-for { font-size: 12.5px; color: var(--fg-subtle); }
.vf-right { display: flex; align-items: center; gap: 18px; }
.vf-std { text-align: right; font-size: 12px; line-height: 1.6; color: var(--fg-subtle); }
.vf-label {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
  color: var(--fg-subtle); margin-bottom: 2px !important;
}
.vf-qr {
  width: 84px; height: 84px; padding: 6px; flex-shrink: 0;
  border-radius: var(--radius-md); background: var(--fg-default);
}
.vf-qr svg { display: block; width: 100%; height: 100%; }
.vf-legal {
  width: calc(100% - 48px); max-width: 1032px; margin: 0 auto; padding: 0 0 40px;
  font-size: 12px; color: var(--fg-subtle);
}
@media (max-width: 640px) {
  .vf { margin-top: 44px; }
  .vf-inner { width: calc(100% - 36px); flex-direction: column; align-items: flex-start; padding: 28px 0 20px; }
  .vf-right { width: 100%; justify-content: space-between; flex-direction: row-reverse; }
  .vf-std { text-align: left; }
  .vf-legal { width: calc(100% - 36px); padding: 0 0 32px; }
}
`
