'use client'

import { useEffect, useState } from 'react'

/**
 * Buyer-tier band rendered into the passport document between the chapters
 * and the integrity block:
 *
 *   1. ImpactCalculator — shipment tonnage + internal carbon price → avoided
 *      CO₂e versus the passport's own `sustainability.pcf.industryAverage`,
 *      with illustrative equivalences and an INR scope-3 value.
 *   2. ShareToolbar — copy link · LinkedIn · embed code.
 *
 * A single client island so the sliders and clipboard work without a server
 * round-trip. The calculator only renders when the passport itself carries a
 * benchmark that this product beats: no benchmark is ever assumed or typed in.
 */

type Dict = Record<string, unknown>
function asDict(v: unknown): Dict {
  return v && typeof v === 'object' ? (v as Dict) : {}
}
function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim().length > 0) {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}
function str(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s.length === 0 ? null : s
}
function fmt(n: number, digits = 2): string {
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (Math.abs(n) >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: digits })
  if (Math.abs(n) >= 0.001) return n.toLocaleString('en-US', { maximumFractionDigits: digits + 1 })
  return n.toExponential(2)
}
function fmtINR(n: number): string {
  // Indian numbering — lakh / crore.
  if (n >= 1e7) return `${(n / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore`
  if (n >= 1e5) return `${(n / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh`
  return n.toLocaleString('en-IN', { maximumFractionDigits: 0 })
}

export interface MarketingBandProps {
  body: Record<string, unknown>
  resolverUrl: string
  productName: string
}

export function MarketingBand({ body, resolverUrl, productName }: MarketingBandProps) {
  const sustainability = asDict(body.sustainability)
  const pcf = asDict(sustainability.pcf)
  const pcfValue = num(pcf.value)
  const pcfUnit = (str(pcf.unit) ?? 'kg CO2e/kg').replace(/CO2/g, 'CO₂')
  const industryAvg = asDict(pcf.industryAverage)
  const industryValue = num(industryAvg.value)
  const industryLabel = str(industryAvg.source) ?? 'industry average'
  const showCalculator = pcfValue !== null && industryValue !== null && industryValue > pcfValue

  return (
    <section className="dpp-mb" aria-labelledby="dpp-mb-title">
      <MbStyle />
      <header className="dpp-mb__head">
        <p className="dpp-mb__eyebrow">For buyers</p>
        <h2 className="dpp-mb__title" id="dpp-mb-title">
          {showCalculator ? 'Your Scope 3 impact' : 'Share this passport'}
        </h2>
        {showCalculator ? (
          <p className="dpp-mb__sub">
            Enter your shipment size and internal carbon price. Every figure is the difference between this
            passport&rsquo;s verified footprint and the {industryLabel} it declares.
          </p>
        ) : null}
      </header>

      {showCalculator && pcfValue !== null && industryValue !== null ? (
        <ImpactCalculator
          pcfValue={pcfValue}
          pcfUnit={pcfUnit}
          industryValue={industryValue}
          industryLabel={industryLabel}
        />
      ) : null}

      <ShareToolbar resolverUrl={resolverUrl} productName={productName} />
    </section>
  )
}

// ── Impact calculator ──────────────────────────────────────────────────────

const CARS_PER_TONNE_CO2 = 1 / 4.6 // EPA: 1 typical passenger car ≈ 4.6 tCO₂e/year
const TREES_PER_TONNE_CO2 = 1 / 0.022 // 1 mature tree ≈ 0.022 tCO₂e/year sequestered
const FLIGHTS_PER_TONNE_CO2 = 1 / 0.99 // 1 transatlantic flight ≈ 0.99 tCO₂e

function ImpactCalculator({
  pcfValue,
  pcfUnit,
  industryValue,
  industryLabel,
}: {
  pcfValue: number
  pcfUnit: string
  industryValue: number
  industryLabel: string
}) {
  const [tonnes, setTonnes] = useState<number>(24)
  const [carbonPrice, setCarbonPrice] = useState<number>(8000) // INR / tCO₂e
  // (kg CO₂e/kg avoided) × (tonnes of metal) = tonnes CO₂e avoided.
  const avoidedTonnesCO2e = Math.max(0, industryValue - pcfValue) * tonnes
  const inrSaved = avoidedTonnesCO2e * carbonPrice

  return (
    <div className="dpp-mb__card">
      <div className="dpp-mb__controls">
        <label className="dpp-mb__field">
          <span className="dpp-mb__field-label">Shipment size</span>
          <span className="dpp-mb__field-row">
            <input
              type="range"
              min={1}
              max={500}
              step={1}
              value={Math.min(tonnes, 500)}
              onChange={(e) => setTonnes(Number(e.target.value))}
              className="dpp-mb__slider"
              aria-label="Shipment size in tonnes"
            />
            <span className="dpp-mb__num-wrap">
              <input
                type="number"
                min={1}
                max={5000}
                step={1}
                value={tonnes}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (Number.isFinite(n) && n > 0) setTonnes(Math.min(n, 5000))
                }}
                className="dpp-mb__num"
                aria-label="Shipment size, tonnes of metal"
              />
              <span className="dpp-mb__unit">t</span>
            </span>
          </span>
        </label>

        <label className="dpp-mb__field">
          <span className="dpp-mb__field-label">Internal carbon price</span>
          <span className="dpp-mb__field-row">
            <input
              type="range"
              min={500}
              max={20000}
              step={500}
              value={Math.min(carbonPrice, 20000)}
              onChange={(e) => setCarbonPrice(Number(e.target.value))}
              className="dpp-mb__slider"
              aria-label="Internal carbon price, rupees per tonne CO₂e"
            />
            <span className="dpp-mb__num-wrap">
              <input
                type="number"
                min={0}
                max={50000}
                step={100}
                value={carbonPrice}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (Number.isFinite(n) && n >= 0) setCarbonPrice(Math.min(n, 50000))
                }}
                className="dpp-mb__num dpp-mb__num--wide"
                aria-label="Internal carbon price, rupees per tonne CO₂e"
              />
              <span className="dpp-mb__unit">₹/t</span>
            </span>
          </span>
        </label>

        <p className="dpp-mb__basis">
          {fmt(pcfValue)} vs {fmt(industryValue)} {pcfUnit} ({industryLabel})
        </p>
      </div>

      <div className="dpp-mb__output" aria-live="polite">
        <p className="dpp-mb__label">CO₂e avoided by sourcing this material</p>
        <p className="dpp-mb__hero">
          <span className="dpp-mb__hero-num">{fmt(avoidedTonnesCO2e, 1)}</span>
          <span className="dpp-mb__hero-unit">tonnes CO₂e</span>
        </p>

        <dl className="dpp-mb__equiv">
          <div>
            <dt>Passenger cars, one year</dt>
            <dd>{fmt(avoidedTonnesCO2e * CARS_PER_TONNE_CO2, 0)}</dd>
          </div>
          <div>
            <dt>Mature trees, one year</dt>
            <dd>{fmt(avoidedTonnesCO2e * TREES_PER_TONNE_CO2, 0)}</dd>
          </div>
          <div>
            <dt>Transatlantic flights</dt>
            <dd>{fmt(avoidedTonnesCO2e * FLIGHTS_PER_TONNE_CO2, 0)}</dd>
          </div>
        </dl>

        <p className="dpp-mb__inr">
          <span>Scope 3 value at ₹{carbonPrice.toLocaleString('en-IN')} per tCO₂e</span>
          <strong>₹{fmtINR(inrSaved)}</strong>
        </p>
      </div>

      <p className="dpp-mb__foot">
        Equivalences are illustrative (EPA 4.6 tCO₂e per car-year, USDA 22 kg per tree-year, ICAO 0.99 tCO₂e
        per economy seat). Scope 3 monetisation depends on your own shadow-price methodology.
      </p>
    </div>
  )
}

// ── Share toolbar ──────────────────────────────────────────────────────────

function ShareToolbar({ resolverUrl, productName }: { resolverUrl: string; productName: string }) {
  const [embedOpen, setEmbedOpen] = useState(false)
  const [copied, setCopied] = useState<'link' | 'embed' | null>(null)
  const embedCode = `<iframe src="${resolverUrl}" width="100%" height="540" style="border:0;border-radius:12px" title="${productName} — Vedanta · Hindustan Zinc passport"></iframe>`
  const linkedinShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(resolverUrl)}`

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(null), 1800)
    return () => window.clearTimeout(t)
  }, [copied])

  function copy(text: string, which: 'link' | 'embed') {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    navigator.clipboard.writeText(text).then(
      () => setCopied(which),
      () => setCopied(null),
    )
  }

  return (
    <div className="dpp-mb__share">
      <div className="dpp-mb__share-row">
        <button type="button" onClick={() => copy(resolverUrl, 'link')} className="dpp-mb__btn">
          <ShareIcon kind="link" />
          <span aria-live="polite">{copied === 'link' ? 'Link copied' : 'Copy link'}</span>
        </button>
        <a href={linkedinShare} target="_blank" rel="noopener noreferrer" className="dpp-mb__btn">
          <ShareIcon kind="linkedin" />
          <span>Share on LinkedIn</span>
        </a>
        <button
          type="button"
          onClick={() => setEmbedOpen((v) => !v)}
          aria-expanded={embedOpen}
          className="dpp-mb__btn"
        >
          <ShareIcon kind="embed" />
          <span>{embedOpen ? 'Hide embed code' : 'Embed code'}</span>
        </button>
      </div>

      {embedOpen ? (
        <div className="dpp-mb__embed">
          <pre className="dpp-mb__embed-code">{embedCode}</pre>
          <button type="button" onClick={() => copy(embedCode, 'embed')} className="dpp-mb__btn">
            <span aria-live="polite">{copied === 'embed' ? 'Copied' : 'Copy code'}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}

function ShareIcon({ kind }: { kind: 'link' | 'linkedin' | 'embed' }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    width: 15,
    height: 15,
    'aria-hidden': true,
  }
  if (kind === 'link') {
    return (
      <svg {...common}>
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    )
  }
  if (kind === 'linkedin') {
    return (
      <svg {...common}>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  )
}

// ── Styles · c6trail-obsidian tokens only ─────────────────────────────────

function MbStyle() {
  return <style>{MB_CSS}</style>
}

const MB_CSS = `
.dpp-mb { margin-top: 56px; }
.dpp-mb p { margin: 0; }
.dpp-mb__eyebrow {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
  color: var(--fg-subtle);
}
.dpp-mb__title {
  margin: 6px 0 0;
  font-family: var(--font-display); font-weight: 600; font-size: 24px; letter-spacing: -0.015em;
  color: var(--fg-headline);
}
.dpp-mb__sub { margin-top: 6px !important; max-width: 70ch; font-size: var(--text-sm); line-height: 1.6; color: var(--fg-subtle); }

.dpp-mb__card {
  margin-top: 20px;
  display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  border-radius: var(--radius-xl);
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  overflow: hidden;
}
.dpp-mb__controls { padding: 22px 24px; display: flex; flex-direction: column; gap: 22px; border-right: 1px solid var(--surface-border); }
.dpp-mb__field { display: flex; flex-direction: column; gap: 10px; }
.dpp-mb__field-label { font-size: var(--text-sm); font-weight: 600; color: var(--fg-default); }
.dpp-mb__field-row { display: flex; align-items: center; gap: 14px; }
.dpp-mb__slider { flex: 1; min-width: 0; accent-color: var(--color-accent); height: 20px; cursor: pointer; }
.dpp-mb__num-wrap {
  display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
  height: 36px; padding: 0 10px; border-radius: var(--radius-md);
  background: var(--obsidian-2); border: 1px solid var(--surface-border);
}
.dpp-mb__num-wrap:focus-within { border-color: var(--color-accent); }
.dpp-mb__num {
  width: 52px; border: 0; background: transparent; outline: none;
  font: inherit; font-size: var(--text-sm); font-weight: 600; color: var(--fg-default);
  font-variant-numeric: tabular-nums; text-align: right;
  -moz-appearance: textfield;
}
.dpp-mb__num--wide { width: 64px; }
.dpp-mb__num::-webkit-outer-spin-button, .dpp-mb__num::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.dpp-mb__unit { font-size: var(--text-xs); color: var(--fg-subtle); }
.dpp-mb__basis { margin-top: auto !important; font-size: var(--text-xs); color: var(--fg-subtle); font-variant-numeric: tabular-nums; }

.dpp-mb__output { padding: 22px 24px; }
.dpp-mb__label { font-size: var(--text-sm); color: var(--fg-subtle); }
.dpp-mb__hero { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; margin-top: 6px !important; }
.dpp-mb__hero-num {
  font-family: var(--font-display); font-weight: 600; font-size: 48px; line-height: 1.05;
  letter-spacing: -0.03em; color: var(--status-success-fg); font-variant-numeric: tabular-nums;
}
.dpp-mb__hero-unit { font-size: var(--text-base); color: var(--fg-muted); }
.dpp-mb__equiv {
  margin: 18px 0 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid var(--surface-divider);
}
.dpp-mb__equiv > div { padding: 12px 12px 0 0; }
.dpp-mb__equiv > div + div { padding-left: 14px; border-left: 1px solid var(--surface-divider); }
.dpp-mb__equiv dt { font-size: var(--text-xs); color: var(--fg-subtle); }
.dpp-mb__equiv dd {
  margin: 4px 0 0; font-family: var(--font-display); font-weight: 600; font-size: 20px;
  color: var(--fg-default); font-variant-numeric: tabular-nums;
}
.dpp-mb__inr {
  display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px 16px;
  margin-top: 18px !important; padding: 12px 14px;
  border-radius: var(--radius-md); background: var(--obsidian-2);
  font-size: var(--text-sm); color: var(--fg-subtle);
}
.dpp-mb__inr strong { font-weight: 600; color: var(--fg-default); font-variant-numeric: tabular-nums; font-size: 15px; }
.dpp-mb__foot {
  grid-column: 1 / -1;
  padding: 12px 24px; border-top: 1px solid var(--surface-border);
  font-size: var(--text-xs); line-height: 1.6; color: var(--fg-subtle);
}

.dpp-mb__share { margin-top: 16px; }
.dpp-mb__share-row { display: flex; flex-wrap: wrap; gap: 8px; }
.dpp-mb__btn {
  display: inline-flex; align-items: center; gap: 8px;
  height: 36px; padding: 0 14px; border-radius: 10px;
  background: transparent; border: 1px solid var(--surface-border-strong);
  font: inherit; font-size: var(--text-sm); font-weight: 600;
  color: var(--fg-default) !important; text-decoration: none !important; cursor: pointer;
  transition: background var(--motion-fast) var(--ease-standard);
}
.dpp-mb__btn:hover { background: var(--surface-hover); }
.dpp-mb__btn:focus-visible { outline: none; box-shadow: var(--shadow-focus); }
.dpp-mb__embed { margin-top: 12px; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dpp-mb__embed-code {
  margin: 0; width: 100%; padding: 12px 14px;
  border-radius: var(--radius-md); background: var(--obsidian-2); border: 1px solid var(--surface-border);
  font-family: var(--font-mono); font-size: 12px; line-height: 1.6; color: var(--fg-muted);
  white-space: pre-wrap; word-break: break-all;
}

@media (max-width: 860px) {
  .dpp-mb__card { grid-template-columns: minmax(0, 1fr); }
  .dpp-mb__controls { border-right: 0; border-bottom: 1px solid var(--surface-border); }
}
@media (max-width: 640px) {
  .dpp-mb { margin-top: 44px; }
  .dpp-mb__title { font-size: 21px; }
  .dpp-mb__controls, .dpp-mb__output { padding: 18px; }
  .dpp-mb__foot { padding: 12px 18px; }
  .dpp-mb__hero-num { font-size: 40px; }
  .dpp-mb__equiv dd { font-size: 17px; }
  .dpp-mb__btn { flex: 1 1 auto; justify-content: center; }
}
@media print { .dpp-mb { display: none; } }
`
