import type { Route } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight } from 'lucide-react'

import { presets, type SimulatorPreset } from '@dpp/schema'
import { BrandWordmark } from '@dpp/ui'

/**
 * Public root landing for C6 Trail.
 *
 * Production deploys redirect / to a marketing site or the tenant's own home
 * page. This view is what a developer or a curious viewer sees when they hit
 * passport.hzlindia.com directly. Three demo passports anchor the brand:
 * EcoZen as the marquee, CGG Jumbo as the high-volume galvanising case,
 * Refined Lead 99.99 as the LME-registered sibling product.
 *
 * Server Component, no client JS, nothing starts hidden. Visual language is
 * the VolTrail family on `c6trail-obsidian`: slim top bar, centred Outfit
 * hero, restrained obsidian panels with hairline borders, mono only for
 * identifiers. LCIA values come from the simulator presets, never retyped.
 */

const HZL_BPNL = 'BPNLHZL0000001QX'

const ECOZEN = presets['zinc-ecozen-shg-99-995'] as SimulatorPreset
const CGG = presets['zinc-cgg-jumbo'] as SimulatorPreset
const LEAD = presets['lead-pure-99-99'] as SimulatorPreset

type Passport = {
  href: Route
  image: string
  name: string
  kind: string
  grade: string
  pcf: number
  note: string
}

const FEATURED: Passport = {
  href: '/dpp/sample/ecozen' as Route,
  image: '/dpp-assets/products/ecozen.jpg',
  name: 'EcoZen SHG 99.995%',
  kind: 'Special High Grade Zinc',
  grade: 'IS 209:1992 · Chanderiya',
  pcf: ECOZEN.sustainability.pcf.value,
  note: '~75% below the IZA global average',
}

// The CGG photo is low resolution, so secondary passports use small
// thumbnails rather than upscaled hero images.
const SECONDARY: Passport[] = [
  {
    href: '/dpp/sample/zinc-cgg' as Route,
    image: '/dpp-assets/products/zinc-cgg.jpg',
    name: 'CGG Jumbo',
    kind: 'Continuous Galvanising Grade',
    grade: 'ASTM B852 · 1 t jumbos',
    pcf: CGG.sustainability.pcf.value,
    note: 'The high-volume galvanising grade',
  },
  {
    href: '/dpp/sample/lead' as Route,
    image: '/dpp-assets/products/lead.jpg',
    name: 'Refined Lead 99.99%',
    kind: 'Vedanta brand',
    grade: 'IS 27:2023 · LME-registered',
    pcf: LEAD.sustainability.pcf.value,
    note: 'LME brand “Vedanta 99.99”',
  },
]

type MeasureKey =
  | 'pcf'
  | 'resourceUseFossil'
  | 'waterScarcity'
  | 'acidification'
  | 'ozoneDepletion'
  | 'photochemicalOzone'

const MEASURES: { key: MeasureKey; title: string; what: string }[] = [
  { key: 'pcf', title: 'Carbon footprint', what: 'Greenhouse gases, cradle to gate' },
  { key: 'resourceUseFossil', title: 'Fossil resource use', what: 'Energy drawn from fossil fuels' },
  { key: 'waterScarcity', title: 'Water scarcity', what: 'Water use, weighted by local stress' },
  { key: 'acidification', title: 'Acidification', what: 'Emissions that acidify soil and water' },
  { key: 'ozoneDepletion', title: 'Ozone depletion', what: 'Damage to the stratospheric ozone layer' },
  { key: 'photochemicalOzone', title: 'Photochemical ozone', what: 'Ground-level smog formation' },
]

const VERIFY_STEPS: { title: string; body: string; ident: string }[] = [
  {
    title: 'Scan the QR',
    body: 'Every cast slip carries a QR code. It resolves to the passport for that exact batch.',
    ident: '/dpp/<bpnl>/<uuid>',
  },
  {
    title: 'Resolve the issuer',
    body: 'The passport is a query parameter on Hindustan Zinc’s own did:web identity: one DID Document for the legal entity, published on its domain.',
    ident: `did:web:passport.hzlindia.com:${HZL_BPNL}?dpp=<uuid>`,
  },
  {
    title: 'Check the signature',
    body: 'Each passport is a W3C Verifiable Credential signed with Ed25519, and every change is written to a hash-chained audit log.',
    ident: '/.well-known/did.json',
  },
]

const STANDARDS = [
  'Chem-X Sustainability Guideline v1.0',
  'Chem-X Business Identity (CX-0010 BPN)',
  'Chem-X Material ID (W3C did:web)',
  'ISO 14067:2018',
  'ISO 14025 EPD',
  'ESPR Annex III',
  'BIS IS 209 / IS 27',
]

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
}

/** 1.2e-9 → "1.2 × 10⁻⁹"; ordinary values print as-is. */
function fmtNum(v: number): string {
  if (v !== 0 && Math.abs(v) < 0.001) {
    const [mantissa = '', exp = ''] = v.toExponential().split('e')
    const sup = String(Number(exp))
      .split('')
      .map((c) => SUPERSCRIPT[c] ?? c)
      .join('')
    return `${mantissa} × 10${sup}`
  }
  return String(v)
}

/** Schema units are ASCII ("kg CO2e/kg", "m3 world eq/kg"); render them typographically. */
function prettyUnit(u: string): string {
  return u.replace(/CO2/g, 'CO₂').replace(/\bm3\b/g, 'm³')
}

export default function HomePage() {
  return (
    <main className="hp">
      <style>{HOME_CSS}</style>

      <header className="hp-top">
        <div className="hp-top__inner">
          <Link href="/" aria-label="C6 Trail home" className="hp-top__brand">
            <BrandWordmark size={26} />
          </Link>
          <nav className="hp-top__right" aria-label="Sections">
            <a className="hp-top__link" href="#passports">
              Passports
            </a>
            <a className="hp-top__link" href="#measures">
              Six measures
            </a>
            <Link href="/dpp/sample/ecozen" className="hp-btn hp-btn--outline hp-btn--sm">
              Sample passport
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </nav>
        </div>
      </header>

      <Hero />
      <Carbon />

      {/* ── Sample passports ──────────────────────────────── */}
      <section className="hp-section" aria-labelledby="passports">
        <div className="hp-wrap">
          <SectionHead
            id="passports"
            title="Sample passports"
            lede="Three Hindustan Zinc products, each with a complete public passport. Open one and read it the way a buyer or a regulator would."
          />
          <div className="hp-passports">
            <Link href={FEATURED.href} className="hp-panel hp-featured">
              <span className="hp-featured__media">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={FEATURED.image} alt="" />
              </span>
              <span className="hp-featured__body">
                <span className="hp-grade">{FEATURED.grade}</span>
                <span className="hp-featured__name">
                  {FEATURED.name}
                  <span>{FEATURED.kind}</span>
                </span>
                <span className="hp-pcf">
                  <strong>{fmtNum(FEATURED.pcf)}</strong> kg CO₂e/kg
                </span>
                <span className="hp-note">{FEATURED.note}</span>
                <span className="hp-cta-link">
                  Open passport
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </span>
            </Link>
            <div className="hp-passports__side">
              {SECONDARY.map((p) => (
                <Link key={p.href} href={p.href} className="hp-panel hp-compact">
                  <span className="hp-compact__thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt="" />
                  </span>
                  <span className="hp-compact__body">
                    <span className="hp-grade">{p.grade}</span>
                    <span className="hp-compact__name">
                      {p.name}
                      <span>{p.kind}</span>
                    </span>
                    <span className="hp-pcf hp-pcf--sm">
                      <strong>{fmtNum(p.pcf)}</strong> kg CO₂e/kg
                    </span>
                    <span className="hp-note">{p.note}</span>
                    <span className="hp-cta-link">
                      Open passport
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Measures />
      <Verify />

      {/* ── Standards + developer note ────────────────────── */}
      <section className="hp-section">
        <div className="hp-wrap">
          <div className="hp-panel hp-split">
            <div>
              <h2 className="hp-h3">Standards</h2>
              <ul className="hp-standards">
                {STANDARDS.map((st) => (
                  <li key={st}>{st}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="hp-h3">Issue a live passport</h2>
              <p className="hp-dev">
                From a developer machine, run <code>pnpm sim:fire zinc-ecozen-shg-99-995</code> against the
                local API. The QR code on the cast slip resolves back to <code>/dpp/&lt;bpnl&gt;/&lt;uuid&gt;</code>.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="hp-footer">
        <div className="hp-wrap hp-footer__inner">
          <span>
            Issued by Hindustan Zinc Limited · BPNL <code>{HZL_BPNL}</code>
          </span>
          <span>
            Verifiable via <code>/.well-known/did.json</code>
          </span>
          <Link href="/dpp/sample/ecozen" className="hp-footer__link">
            Sample passport
            <ArrowUpRight className="h-3 w-3" aria-hidden />
          </Link>
        </div>
      </footer>
    </main>
  )
}

function Hero() {
  return (
    <section className="hp-hero">
      <p className="hp-kicker">Digital Product Passport · Schema v1.0 · Chem-X aligned</p>
      <h1 className="hp-title">
        Six measures. One trail.
        <span>Verifiable end-to-end.</span>
      </h1>
      <p className="hp-lede">
        Every passport carries the six EF&nbsp;3.1 sustainability metrics, the Catena-X CX-0010 BPN identity
        stack, and a <code>did:web</code> trail back to a real mine in Rajasthan.
      </p>
      <div className="hp-cta">
        <Link href="/dpp/sample/ecozen" className="hp-btn hp-btn--primary hp-btn--lg">
          Open the EcoZen passport
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <a href="#verify" className="hp-btn hp-btn--outline hp-btn--lg">
          How to verify a passport
        </a>
      </div>
    </section>
  )
}

function Carbon() {
  const s = ECOZEN.sustainability
  const pcf = s.pcf
  const avg = pcf.industryAverage
  const max = Math.max(pcf.value, avg?.value ?? 0)
  return (
    <section className="hp-wrap" aria-label="EcoZen carbon footprint">
      <article className="hp-panel hp-carbon">
        <header className="hp-carbon__head">
          <p className="hp-carbon__label">Product carbon footprint</p>
          <p className="hp-carbon__method">EcoZen · cradle-to-gate · {pcf.referenceYear}</p>
        </header>
        <div className="hp-carbon__grid">
          <div className="hp-carbon__main">
            <p className="hp-carbon__value">
              <span className="hp-carbon__num">{fmtNum(pcf.value)}</span>
              <span className="hp-carbon__unit">{prettyUnit(pcf.unit)}</span>
            </p>
            <div className="hp-compare">
              <CompareRow label="EcoZen" value={pcf.value} max={max} good />
              {avg && <CompareRow label={`${avg.source} (${avg.year})`} value={avg.value} max={max} />}
            </div>
          </div>
          <div className="hp-carbon__side">
            <dl className="hp-carbon__facts">
              <div>
                <dt>Primary data</dt>
                <dd>{pcf.primaryDataSharePercent}%</dd>
              </div>
              <div>
                <dt>Data quality</dt>
                <dd>DQR {pcf.dataQualityRating.overall}</dd>
              </div>
              <div>
                <dt>EPD</dt>
                <dd>
                  <code>{s.epd?.registrationNumber ?? '—'}</code>
                </dd>
              </div>
            </dl>
            <p className="hp-carbon__foot">Declared unit: {pcf.declaredUnit}.</p>
          </div>
        </div>
      </article>
    </section>
  )
}

function Measures() {
  const s = ECOZEN.sustainability
  return (
    <section className="hp-section" aria-labelledby="measures">
      <div className="hp-wrap">
        <SectionHead
          id="measures"
          title="What every passport carries"
          lede="Six EF 3.1 impact categories, as set out in the Chem-X Sustainability Guideline. Shown here for EcoZen at the factory gate, each with its characterisation method disclosed."
        />
        <ol className="hp-panel hp-measures">
          {MEASURES.map((m, i) => {
            const c = s[m.key]
            return (
              <li key={m.key} className="hp-measure">
                <span className="hp-measure__index">{String(i + 1).padStart(2, '0')}</span>
                <div className="hp-measure__text">
                  <h3 className="hp-measure__title">{m.title}</h3>
                  <p className="hp-measure__what">{m.what}</p>
                  <p className="hp-measure__method">{c.method.characterizationModel}</p>
                </div>
                <p className="hp-measure__value">
                  <strong>{fmtNum(c.value)}</strong>
                  <span>{prettyUnit(c.unit)}</span>
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

function Verify() {
  return (
    <section className="hp-section" aria-labelledby="verify">
      <div className="hp-wrap">
        <SectionHead
          id="verify"
          title="How to verify a passport"
          lede="You don’t have to take the numbers on trust. Every passport can be checked independently, from the QR code to the issuer’s signature."
        />
        <ol className="hp-verify">
          {VERIFY_STEPS.map((v, i) => (
            <li key={v.title} className="hp-verify__step">
              <div className="hp-verify__marker" aria-hidden>
                <span className="hp-verify__num">{i + 1}</span>
                <span className="hp-verify__line" />
              </div>
              <h3 className="hp-verify__title">{v.title}</h3>
              <p className="hp-verify__body">{v.body}</p>
              <code className="hp-verify__ident">{v.ident}</code>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function SectionHead({ id, title, lede }: { id: string; title: string; lede: string }) {
  return (
    <header className="hp-head">
      <h2 className="hp-head__title" id={id}>
        {title}
      </h2>
      <p className="hp-head__lede">{lede}</p>
    </header>
  )
}

function CompareRow({ label, value, max, good }: { label: string; value: number; max: number; good?: boolean }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0
  return (
    <div className="hp-compare__row">
      <span className="hp-compare__name">{label}</span>
      <span className="hp-compare__track" aria-hidden>
        <span className={`hp-compare__fill${good ? ' is-good' : ''}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="hp-compare__val">{fmtNum(value)}</span>
    </div>
  )
}

// Local styles: c6trail-obsidian tokens only.
const HOME_CSS = `
.hp {
  min-height: 100vh;
  background: var(--surface-page);
  color: var(--fg-default);
  font-family: var(--font-body);
  overflow-x: clip;
}
.hp code { font-family: var(--font-mono); font-size: 0.88em; letter-spacing: -0.01em; }
.hp a { text-underline-offset: 3px; }
.hp-wrap { max-width: 1120px; margin: 0 auto; padding: 0 32px; }
@media (max-width: 640px) { .hp-wrap { padding: 0 20px; } }
.hp-panel {
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-xl);
}

/* Buttons */
.hp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 38px;
  padding: 0 16px;
  border-radius: var(--radius-md);
  font-size: var(--text-base);
  font-weight: 600;
  white-space: nowrap;
  transition: background var(--motion-fast) var(--ease-standard), border-color var(--motion-fast) var(--ease-standard);
}
.hp-btn:focus-visible, .hp-featured:focus-visible, .hp-compact:focus-visible { outline: none; box-shadow: var(--shadow-focus); }
.hp-btn--primary { background: var(--color-accent); color: var(--fg-on-accent); border: 1px solid transparent; }
.hp-btn--primary:hover { background: var(--color-accent-hover); }
.hp-btn--outline { background: transparent; color: var(--fg-default); border: 1px solid var(--surface-border-strong); }
.hp-btn--outline:hover { background: var(--surface-hover); }
.hp-btn--sm { height: 32px; padding: 0 12px; font-size: var(--text-sm); }
.hp-btn--lg { height: 44px; padding: 0 20px; font-size: 15px; border-radius: 10px; }
@media (max-width: 480px) { .hp-cta .hp-btn { width: 100%; } }

/* Top bar */
.hp-top { border-bottom: 1px solid var(--surface-divider); }
.hp-top__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
  padding: 0 28px;
}
@media (max-width: 640px) { .hp-top__inner { padding: 0 16px; } }
.hp-top__brand { display: inline-flex; }
.hp-top__right { display: flex; align-items: center; gap: 20px; }
.hp-top__link { font-size: var(--text-sm); color: var(--fg-muted); transition: color var(--motion-fast) var(--ease-standard); }
.hp-top__link:hover { color: var(--fg-default); }
@media (max-width: 640px) { .hp-top__link { display: none; } }

/* Hero */
.hp-hero { max-width: 820px; margin: 0 auto; padding: 104px 24px 56px; text-align: center; }
.hp-kicker { margin: 0; font-size: var(--text-sm); font-weight: 500; color: var(--fg-subtle); }
.hp-title {
  margin: 18px 0 0;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(40px, 6vw, 64px);
  line-height: 1.04;
  letter-spacing: -0.03em;
  color: var(--fg-headline);
  text-wrap: balance;
}
.hp-title span { display: block; color: var(--fg-subtle); }
.hp-lede {
  margin: 24px auto 0;
  max-width: 54ch;
  font-size: 17px;
  line-height: 1.65;
  color: var(--fg-muted);
  text-wrap: pretty;
}
.hp-lede code { font-size: 0.85em; color: var(--fg-default); }
.hp-cta { margin-top: 32px; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
@media (max-width: 640px) {
  .hp-hero { padding: 64px 20px 40px; }
  .hp-title { letter-spacing: -0.025em; }
  .hp-lede { font-size: 16px; }
}

/* Carbon panel */
.hp-carbon { overflow: hidden; box-shadow: var(--elev-3); }
.hp-carbon__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 16px 24px;
  border-bottom: 1px solid var(--surface-divider);
}
.hp-carbon__label { margin: 0; font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.hp-carbon__method { margin: 0; font-size: var(--text-xs); color: var(--fg-subtle); }
.hp-carbon__grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
.hp-carbon__main { padding: 26px 24px 24px; }
.hp-carbon__side { padding: 26px 24px 24px; border-left: 1px solid var(--surface-divider); display: flex; flex-direction: column; justify-content: space-between; gap: 16px; }
.hp-carbon__value { margin: 0; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.hp-carbon__num {
  font-family: var(--font-display);
  font-size: clamp(52px, 6vw, 64px);
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.035em;
  color: var(--fg-headline);
  font-variant-numeric: lining-nums tabular-nums;
}
.hp-carbon__unit { font-size: var(--text-base); color: var(--fg-subtle); }
.hp-compare { margin-top: 22px; display: grid; gap: 10px; }
.hp-compare__row {
  display: grid;
  grid-template-columns: minmax(0, 150px) minmax(0, 1fr) 36px;
  gap: 12px;
  align-items: center;
  font-size: var(--text-xs);
}
.hp-compare__name { color: var(--fg-subtle); line-height: 1.35; }
.hp-compare__track { height: 6px; border-radius: var(--radius-pill); background: var(--surface-hover); overflow: hidden; }
.hp-compare__fill { display: block; height: 100%; border-radius: var(--radius-pill); background: var(--chart-4); opacity: 0.55; }
.hp-compare__fill.is-good { background: var(--color-accent); opacity: 1; }
.hp-compare__val { text-align: right; font-variant-numeric: tabular-nums; color: var(--fg-muted); font-weight: 600; }
.hp-carbon__facts { margin: 0; display: grid; grid-template-columns: auto auto minmax(0, 1fr); }
.hp-carbon__facts > div { padding-right: 16px; }
.hp-carbon__facts > div + div { padding-left: 16px; border-left: 1px solid var(--surface-divider); }
.hp-carbon__facts dt { font-size: var(--text-label); color: var(--fg-subtle); }
.hp-carbon__facts dd { margin: 4px 0 0; font-size: var(--text-lg); font-weight: 600; color: var(--fg-default); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.hp-carbon__facts dd code { font-size: var(--text-xs); font-weight: 500; }
.hp-carbon__foot { margin: 0; padding-top: 14px; border-top: 1px solid var(--surface-divider); font-size: var(--text-xs); line-height: 1.55; color: var(--fg-subtle); }
@media (max-width: 860px) {
  .hp-carbon__grid { grid-template-columns: minmax(0, 1fr); }
  .hp-carbon__side { border-left: 0; border-top: 1px solid var(--surface-divider); }
}
@media (max-width: 480px) {
  .hp-carbon__head, .hp-carbon__main, .hp-carbon__side { padding-left: 16px; padding-right: 16px; }
  .hp-carbon__facts { grid-template-columns: 1fr 1fr; row-gap: 12px; }
  .hp-carbon__facts > div:nth-child(3) { grid-column: 1 / -1; padding-left: 0; border-left: 0; }
  .hp-compare__row { grid-template-columns: minmax(0, 104px) minmax(0, 1fr) 30px; }
}

/* Sections */
.hp-section { padding-top: 112px; }
.hp-head { max-width: 660px; margin: 0 auto 40px; text-align: center; }
.hp-head__title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(28px, 3.4vw, 38px);
  line-height: 1.12;
  letter-spacing: -0.025em;
  color: var(--fg-headline);
  scroll-margin-top: 32px;
  text-wrap: balance;
}
.hp-head__lede { margin: 14px auto 0; max-width: 60ch; font-size: 15px; line-height: 1.65; color: var(--fg-muted); text-wrap: pretty; }
.hp-h3 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 20px;
  letter-spacing: -0.015em;
  color: var(--fg-headline);
}
@media (max-width: 640px) { .hp-section { padding-top: 80px; } .hp-head { margin-bottom: 28px; } }

/* Passports */
.hp-passports { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 20px; }
.hp-passports__side { display: grid; gap: 20px; }
.hp-featured, .hp-compact {
  color: inherit;
  transition: border-color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.hp-featured:hover, .hp-compact:hover { border-color: var(--surface-border-strong); background: var(--surface-recessed); }
.hp-featured { display: flex; flex-direction: column; overflow: hidden; }
.hp-featured__media { display: block; aspect-ratio: 16 / 8; background: var(--surface-recessed); border-bottom: 1px solid var(--surface-divider); overflow: hidden; }
.hp-featured__media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.hp-featured__body { display: flex; flex-direction: column; gap: 6px; padding: 22px 24px; flex: 1; }
.hp-grade { font-size: var(--text-xs); color: var(--fg-subtle); }
.hp-featured__name, .hp-compact__name {
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--fg-headline);
  line-height: 1.2;
}
.hp-featured__name { font-size: 26px; }
.hp-compact__name { font-size: 19px; }
.hp-featured__name span, .hp-compact__name span {
  display: block;
  margin-top: 2px;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 500;
  letter-spacing: 0;
  color: var(--fg-muted);
}
.hp-pcf { margin-top: 10px; font-size: var(--text-sm); color: var(--fg-subtle); }
.hp-pcf strong {
  margin-right: 4px;
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: -0.03em;
  color: var(--fg-headline);
  font-variant-numeric: lining-nums tabular-nums;
}
.hp-pcf--sm { margin-top: 6px; }
.hp-pcf--sm strong { font-size: 24px; }
.hp-note { font-size: var(--text-sm); color: var(--fg-muted); }
.hp-cta-link {
  margin-top: auto;
  padding-top: 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-accent);
}
.hp-featured:hover .hp-cta-link, .hp-compact:hover .hp-cta-link { text-decoration: underline; }
.hp-compact { display: flex; gap: 18px; padding: 18px; }
.hp-compact__thumb {
  flex-shrink: 0;
  width: 112px;
  height: 112px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid var(--surface-divider);
  background: var(--surface-recessed);
}
.hp-compact__thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.hp-compact__body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.hp-compact .hp-cta-link { padding-top: 10px; }
@media (max-width: 900px) { .hp-passports { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) {
  .hp-compact { gap: 14px; padding: 16px; }
  .hp-compact__thumb { width: 72px; height: 72px; }
  .hp-featured__body { padding: 18px; }
  .hp-featured__name { font-size: 22px; }
}

/* Measures: one panel, two columns of rows */
.hp-measures {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  overflow: hidden;
}
.hp-measure {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: 22px 24px;
  border-top: 1px solid var(--surface-divider);
}
.hp-measure:nth-child(-n + 2) { border-top: 0; }
.hp-measure:nth-child(even) { border-left: 1px solid var(--surface-divider); }
.hp-measure__index { padding-top: 3px; font-size: var(--text-xs); font-weight: 600; color: var(--fg-subtle); font-variant-numeric: tabular-nums; }
.hp-measure__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--fg-headline);
}
.hp-measure__what { margin: 3px 0 0; font-size: var(--text-sm); color: var(--fg-muted); }
.hp-measure__method { margin: 10px 0 0; font-size: var(--text-xs); line-height: 1.5; color: var(--fg-subtle); }
.hp-measure__value { margin: 0; display: flex; flex-direction: column; align-items: flex-end; text-align: right; gap: 3px; }
.hp-measure__value strong {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: -0.025em;
  color: var(--fg-headline);
  font-variant-numeric: lining-nums tabular-nums;
  white-space: nowrap;
}
.hp-measure__value span { font-size: var(--text-xs); color: var(--fg-subtle); white-space: nowrap; }
@media (max-width: 860px) {
  .hp-measures { grid-template-columns: minmax(0, 1fr); }
  .hp-measure:nth-child(2) { border-top: 1px solid var(--surface-divider); }
  .hp-measure:nth-child(even) { border-left: 0; }
}
@media (max-width: 480px) {
  .hp-measure { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 18px 16px; }
  .hp-measure__value { flex-direction: row; align-items: baseline; gap: 8px; margin-top: 6px; }
  .hp-measure__index { padding-top: 0; }
}

/* Verify */
.hp-verify {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 32px;
}
.hp-verify__marker { display: flex; align-items: center; margin-bottom: 18px; }
.hp-verify__num {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--surface-border-strong);
  background: var(--surface-card);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--fg-default);
}
.hp-verify__step:last-child .hp-verify__num { border-color: var(--color-accent); color: var(--color-accent); }
.hp-verify__line { flex: 1; height: 1px; margin-left: 10px; background: var(--surface-border); }
.hp-verify__step:last-child .hp-verify__line { display: none; }
.hp-verify__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--fg-headline);
}
.hp-verify__body { margin: 8px 0 0; font-size: var(--text-sm); line-height: 1.65; color: var(--fg-muted); }
.hp-verify__ident {
  display: block;
  margin-top: 14px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
  font-size: var(--text-xs) !important;
  color: var(--fg-default);
  overflow-wrap: anywhere;
}
@media (max-width: 860px) {
  .hp-verify { grid-template-columns: minmax(0, 1fr); gap: 32px; }
  .hp-verify__line { display: none; }
}

/* Standards + dev */
.hp-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.hp-split > div { padding: 26px 28px; }
.hp-split > div + div { border-left: 1px solid var(--surface-divider); }
@media (max-width: 860px) {
  .hp-split { grid-template-columns: minmax(0, 1fr); }
  .hp-split > div + div { border-left: 0; border-top: 1px solid var(--surface-divider); }
}
@media (max-width: 480px) { .hp-split > div { padding: 22px 16px; } }
.hp-standards { margin: 14px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.hp-standards li {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--surface-border);
  font-size: var(--text-xs);
  color: var(--fg-muted);
}
.hp-dev { margin: 14px 0 0; font-size: var(--text-sm); line-height: 1.7; color: var(--fg-muted); }
.hp-dev code { color: var(--fg-default); }

/* Footer */
.hp-footer { margin-top: 96px; border-top: 1px solid var(--surface-divider); }
.hp-footer__inner {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  align-items: center;
  padding-top: 22px;
  padding-bottom: 26px;
  font-size: var(--text-xs);
  color: var(--fg-subtle);
}
.hp-footer code { color: var(--fg-muted); }
.hp-footer__link {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  color: var(--fg-muted);
}
.hp-footer__link:hover { color: var(--fg-default); text-decoration: underline; }
@media (max-width: 640px) { .hp-footer__link { margin-left: 0; } }
`
