import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  Factory,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'

import { presets, type SimulatorPreset } from '@dpp/schema'

import { DEFAULT_LANDING, type Role } from '@/lib/auth'
import { BrandMark } from '@/components/shell/BrandMark'

/**
 * Marketing landing for the console (`/`, signed-out visitors only).
 *
 * Server Component, zero client JS: every section paints on first load and
 * nothing starts hidden. Visual language follows the VolTrail family on the
 * `c6trail-obsidian` theme: a slim top bar, a centred Outfit hero, restrained
 * obsidian panels with hairline borders, mono only for identifiers, and a
 * split sign-in block (trail diagram left, role card right). LCIA values are
 * read from the simulator presets, never retyped.
 */

// Public viewer origin. The console has no `/dpp/*` route; sample passports
// live on web-public, so links must be absolute.
const PUBLIC_BASE = (process.env.NEXT_PUBLIC_RESOLVER_BASE_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
)
const sampleUrl = (slug: string) => `${PUBLIC_BASE}/dpp/sample/${slug}`

const HZL_BPNL = 'BPNLHZL0000001QX'
const MATERIAL_DID = `did:web:passport.hzlindia.com:${HZL_BPNL}?dpp=<uuid>`

const ECOZEN = presets['zinc-ecozen-shg-99-995'] as SimulatorPreset
const CGG = presets['zinc-cgg-jumbo'] as SimulatorPreset
const LEAD = presets['lead-pure-99-99'] as SimulatorPreset

// ── Demo roles (preserves the /api/auth/sign-in contract) ───────────────
const DEMO_ROLES: { id: Role; label: string; tag: string; icon: LucideIcon }[] = [
  { id: 'tenant_admin', label: 'Tenant admin', tag: 'Sustainability lead', icon: LayoutDashboard },
  { id: 'dpp_operator', label: 'DPP operator', tag: 'Casthouse operations', icon: Factory },
  { id: 'dpp_reviewer', label: 'DPP reviewer', tag: 'QA and publish', icon: ClipboardCheck },
  { id: 'tenant_auditor', label: 'Tenant auditor', tag: 'Read-only audit', icon: ScrollText },
  { id: 'it_administrator', label: 'IT administrator', tag: 'SSO and integrations', icon: KeyRound },
  { id: 'verifier', label: 'Verifier', tag: 'DNV · Bureau Veritas', icon: BadgeCheck },
  { id: 'authority', label: 'EU authority', tag: 'Market surveillance', icon: Landmark },
  { id: 'customer_user', label: 'Customer portal', tag: 'Tata Steel · JSW', icon: Building2 },
]

// ── FY 2024-25 context (HZL Sustainability Report) ──────────────────────
const CONTEXT_FACTS: { value: string; label: string }[] = [
  { value: '827 kt', label: 'Zinc produced' },
  { value: '225 kt', label: 'Lead produced' },
  { value: '687 t', label: 'Silver produced' },
  { value: '#1', label: 'S&P CSA · Metals & Mining' },
]

// ── Six EF 3.1 categories (EcoZen, from the preset) ─────────────────────
type MeasureKey =
  | 'pcf'
  | 'resourceUseFossil'
  | 'waterScarcity'
  | 'acidification'
  | 'ozoneDepletion'
  | 'photochemicalOzone'

const MEASURES: { key: MeasureKey; code: string; title: string }[] = [
  { key: 'pcf', code: 'PCF', title: 'Product carbon footprint' },
  { key: 'resourceUseFossil', code: 'RU-F', title: 'Resource use, fossils' },
  { key: 'waterScarcity', code: 'WS', title: 'Water scarcity' },
  { key: 'acidification', code: 'AP', title: 'Acidification' },
  { key: 'ozoneDepletion', code: 'ODP', title: 'Ozone depletion' },
  { key: 'photochemicalOzone', code: 'POCP', title: 'Photochemical ozone formation' },
]

// ── Flagship products ──────────────────────────────────────────────────
type Flagship = {
  slug: string
  image: string
  badge: string
  name: string
  grade: string
  pcf: number
  meta: string
  bullets: string[]
}

const FEATURED: Flagship = {
  slug: 'ecozen',
  image: '/products/ecozen.jpg',
  badge: 'Marquee',
  name: 'EcoZen SHG 99.995%',
  grade: 'IS 209:1992 · LME Vedanta SHG 99.995',
  pcf: ECOZEN.sustainability.pcf.value,
  meta: '~75% below the IZA global SHG average',
  bullets: ['EPD-IES-0006472:001', 'IZA Zinc Mark · Chanderiya'],
}

// Source photos vary in resolution; the secondary products use small
// thumbnails so the low-resolution CGG shot is never upscaled.
const SECONDARY: Flagship[] = [
  {
    slug: 'zinc-cgg',
    image: '/products/zinc-cgg.jpg',
    badge: 'Volume',
    name: 'CGG Jumbo, Continuous Galvanising',
    grade: 'ASTM B852-13 · 1 t jumbos',
    pcf: CGG.sustainability.pcf.value,
    meta: 'Tata Steel · JSW Steel anchor grade',
    bullets: ['Al control 0.25–0.80%', 'Hot-dip galvanising spec'],
  },
  {
    slug: 'lead',
    image: '/products/lead.jpg',
    badge: 'LME registered',
    name: 'Refined Lead 99.99, Vedanta brand',
    grade: 'IS 27:2023 · 25 kg ingots',
    pcf: LEAD.sustainability.pcf.value,
    meta: 'LME brand “Vedanta 99.99”',
    bullets: ['Battery and radiation shielding', 'Chanderiya integrated smelter'],
  },
]

// ── Trail: mine → smelter → passport ────────────────────────────────────
const MINES = ['Rampura Agucha', 'Sindesar Khurd', 'Rajpura Dariba', 'Zawar', 'Kayad']
const SMELTERS = ['Chanderiya', 'Dariba', 'Debari', 'Pantnagar']

const TRAIL: { step: string; title: string; body: string; sites?: string }[] = [
  {
    step: 'Mine',
    title: 'Ore and concentrate',
    body: 'Every mine is a BPDM site under the Hindustan Zinc legal entity, so origin is an identifier, not a free-text field.',
    sites: MINES.join(' · '),
  },
  {
    step: 'Smelter',
    title: 'Cast event',
    body: 'Each cast is posted as a cast event, schema-validated and plausibility-checked before anything is generated.',
    sites: SMELTERS.join(' · '),
  },
  {
    step: 'Issue',
    title: 'Generate, sign, audit',
    body: 'The generator builds the Chem-X v1.0 body, the signer wraps it in a W3C VC with an Ed25519 proof, and the audit log appends a hash-chained entry.',
  },
  {
    step: 'Passport',
    title: 'Resolve anywhere',
    body: 'The QR on the cast slip resolves to a did:web Material URL on the legal entity’s DID, then to the public passport.',
  },
]

// ── Trust scaffold ──────────────────────────────────────────────────────
const PILLARS: { title: string; body: string; ident: string }[] = [
  {
    title: 'Business identity',
    body: 'Catena-X CX-0010 BPNs with ISO/IEC 7064 check digits for the legal entity, every site and every address.',
    ident: HZL_BPNL,
  },
  {
    title: 'Material ID',
    body: 'One DID Document per legal entity. Materials ride as query parameters, never as their own DID.',
    ident: 'did:web:…:BPNL?dpp=<uuid>',
  },
  {
    title: 'Signed credential',
    body: 'Each passport is a W3C VC 2.0 envelope over a canonicalised body, signed with Ed25519.',
    ident: 'Ed25519Signature2020',
  },
  {
    title: 'Chain of custody',
    body: 'Custody, ownership and end-of-life credentials extend the trail from cradle to grave.',
    ident: 'audit_log · hash chain',
  },
]

const STANDARDS = [
  'Chem-X Sustainability v1.0',
  'Chem-X Business Identity (CX-0010)',
  'Chem-X Material ID · did:web',
  'ISO 14067:2018',
  'ISO 14025 EPD',
  'ISO 50001',
  'ISO 14001',
  'ISO 45001',
  'IZA Zinc Mark',
  'ICMM (since 2025)',
  'BIS · IS 209 / IS 27',
  'ASTM B852-13',
  'LME registered brands',
  'LBMA (silver)',
  'GRI 14 · Mining',
  'IFRS S2',
  'TNFD',
  'EU ESPR',
]

// ── Formatting helpers ──────────────────────────────────────────────────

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

// ── Page ────────────────────────────────────────────────────────────────

export function Landing() {
  return (
    <main className="lp">
      <style>{LANDING_CSS}</style>
      <Topbar />
      <Hero />
      <Specimen />
      <ContextFacts />
      <SixMeasures />
      <Trail />
      <Products />
      <Trust />
      <SignIn />
      <Footer />
    </main>
  )
}

function Topbar() {
  return (
    <header className="lp-topbar">
      <div className="lp-topbar__inner">
        <a className="lp-brand" href="#top" aria-label="C6 Trail home">
          <BrandMark size={28} />
          <span className="lp-brand__text">
            <strong>C6 Trail</strong>
            <span>Vedanta · Hindustan Zinc</span>
          </span>
        </a>
        <nav className="lp-topbar__right" aria-label="Primary">
          <a className="lp-topbar__link" href={sampleUrl('ecozen')} target="_blank" rel="noreferrer">
            Sample passport
          </a>
          <a href="#signin" className="lp-btn lp-btn--outline lp-btn--sm">
            Sign in
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </nav>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section id="top" className="lp-hero">
      <div className="lp-hero__inner">
        <p className="lp-kicker">Digital Product Passports · Chem-X v1.0 aligned</p>
        <h1 className="lp-hero__title">
          Six measures. One trail.
          <span>Verifiable end-to-end.</span>
        </h1>
        <p className="lp-hero__lede">
          A signed passport for every cast of zinc, lead and silver from Hindustan Zinc. Six EF&nbsp;3.1
          measures, CX-0010 business identity and a <span className="lp-ident">did:web</span> trail back to a
          real mine in Rajasthan.
        </p>
        <div className="lp-hero__cta">
          <form method="post" action="/api/auth/sign-in">
            <input type="hidden" name="role" value="tenant_admin" />
            <button type="submit" className="lp-btn lp-btn--primary lp-btn--lg">
              Open the console
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          </form>
          <a href={sampleUrl('ecozen')} className="lp-btn lp-btn--outline lp-btn--lg" target="_blank" rel="noreferrer">
            View a sample passport
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <p className="lp-hero__note">
          Demo mode, no credentials needed. Or <a href="#signin">choose a role</a> to land on that role’s
          workspace.
        </p>
      </div>
    </section>
  )
}

/** A slice of the EcoZen passport, as the console issues it. */
function Specimen() {
  const pcf = ECOZEN.sustainability.pcf
  const avg = pcf.industryAverage
  const max = Math.max(pcf.value, avg?.value ?? 0)
  return (
    <section className="lp-wrap lp-specimen-wrap" aria-label="Sample passport preview">
      <article className="lp-panel lp-specimen">
        <header className="lp-specimen__head">
          <div className="min-w-0">
            <p className="lp-specimen__name">{ECOZEN.label}</p>
            <p className="lp-specimen__sub">Chanderiya smelter · cradle-to-gate · {pcf.referenceYear}</p>
          </div>
          <span className="lp-tag">Sample passport</span>
        </header>
        <div className="lp-specimen__grid">
          <div className="lp-specimen__media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={FEATURED.image} alt="Stacked EcoZen SHG 99.995 zinc ingots" />
          </div>

          <div className="lp-specimen__carbon">
            <p className="lp-label">Product carbon footprint</p>
            <p className="lp-specimen__value">
              <span>{fmtNum(pcf.value)}</span>
              <span className="lp-unit">{prettyUnit(pcf.unit)}</span>
            </p>
            <div
              className="lp-bars"
              role="img"
              aria-label={`EcoZen ${pcf.value} versus ${avg?.source ?? 'industry average'} ${avg?.value ?? ''}`}
            >
              <BarRow label="EcoZen" value={pcf.value} max={max} accent />
              {avg && <BarRow label={`${avg.source} (${avg.year})`} value={avg.value} max={max} />}
            </div>
            <dl className="lp-facts">
              <div>
                <dt>Primary data</dt>
                <dd>{pcf.primaryDataSharePercent}%</dd>
              </div>
              <div>
                <dt>Data quality</dt>
                <dd>DQR {pcf.dataQualityRating.overall}</dd>
              </div>
              <div>
                <dt>Renewable power</dt>
                <dd>{ECOZEN.sustainability.renewableElectricityPercent ?? '—'}%</dd>
              </div>
            </dl>
          </div>

          <div className="lp-specimen__ids">
            <dl>
              <div>
                <dt>Issuer BPNL</dt>
                <dd className="lp-ident">{HZL_BPNL}</dd>
              </div>
              <div>
                <dt>Material ID</dt>
                <dd className="lp-ident lp-break">{MATERIAL_DID}</dd>
              </div>
              <div>
                <dt>EPD</dt>
                <dd className="lp-ident">{ECOZEN.sustainability.epd?.registrationNumber ?? '—'}</dd>
              </div>
            </dl>
            <a className="lp-textlink" href={sampleUrl('ecozen')} target="_blank" rel="noreferrer">
              Open the full passport
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </a>
          </div>
        </div>
      </article>
    </section>
  )
}

function BarRow({ label, value, max, accent }: { label: string; value: number; max: number; accent?: boolean }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0
  return (
    <div className="lp-bar">
      <span className="lp-bar__label">{label}</span>
      <span className="lp-bar__track">
        <span className={`lp-bar__fill${accent ? ' is-accent' : ''}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="lp-bar__value">{fmtNum(value)}</span>
    </div>
  )
}

function ContextFacts() {
  return (
    <section className="lp-wrap lp-context" aria-label="Hindustan Zinc FY 2024-25">
      <p className="lp-context__caption">Hindustan Zinc, FY 2024-25</p>
      <dl className="lp-context__list">
        {CONTEXT_FACTS.map((m) => (
          <div key={m.label}>
            <dd>{m.value}</dd>
            <dt>{m.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}

function SectionHead({ id, title, lede }: { id?: string; title: string; lede?: string }) {
  return (
    <header className="lp-head" id={id}>
      <h2 className="lp-head__title">{title}</h2>
      {lede && <p className="lp-head__lede">{lede}</p>}
    </header>
  )
}

function SixMeasures() {
  const s = ECOZEN.sustainability
  return (
    <section className="lp-section" aria-labelledby="measures">
      <div className="lp-wrap">
        <SectionHead
          id="measures"
          title="Six measures, methodology disclosed"
          lede="EcoZen at the factory gate. Each EF 3.1 category is computed per Chem-X v1.0 and carries its method, data-quality rating and primary-data share into the passport."
        />
        <div className="lp-panel lp-measures">
          <div className="lp-measures__row lp-measures__row--head" aria-hidden>
            <span>Category</span>
            <span>Value per kg</span>
            <span>Characterisation method</span>
            <span>Primary data</span>
            <span>DQR</span>
          </div>
          {MEASURES.map((m) => {
            const c = s[m.key]
            return (
              <div key={m.key} className="lp-measures__row">
                <span className="lp-measures__cat">
                  <span className="lp-code">{m.code}</span>
                  {m.title}
                </span>
                <span className="lp-measures__val">
                  <strong>{fmtNum(c.value)}</strong>
                  <span className="lp-unit">{prettyUnit(c.unit)}</span>
                </span>
                <span className="lp-measures__method">{c.method.characterizationModel}</span>
                <span className="lp-measures__num">
                  <span className="lp-mobile-label">Primary data </span>
                  {c.primaryDataSharePercent}%
                </span>
                <span className="lp-measures__num">
                  <span className="lp-mobile-label">DQR </span>
                  {c.dataQualityRating.overall}
                </span>
              </div>
            )
          })}
          <p className="lp-measures__foot">
            Declared unit: {s.pcf.declaredUnit}. LCI database {s.pcf.lciDatabase?.name}{' '}
            {s.pcf.lciDatabase?.version}. DQR on the TfS PCF scale (1 best, 5 worst).
          </p>
        </div>
      </div>
    </section>
  )
}

function Trail() {
  return (
    <section className="lp-section" aria-labelledby="trail">
      <div className="lp-wrap">
        <SectionHead
          id="trail"
          title="From a mine in Rajasthan to a passport in your hand"
          lede="Every step writes to the same record, under the same legal-entity identity, so a buyer or regulator can walk the trail backwards."
        />
        <ol className="lp-trail">
          {TRAIL.map((t, i) => (
            <li key={t.step} className="lp-trail__step">
              <div className="lp-trail__marker" aria-hidden>
                <span className="lp-trail__dot">{i + 1}</span>
                <span className="lp-trail__line" />
              </div>
              <p className="lp-trail__step-label">{t.step}</p>
              <h3 className="lp-trail__title">{t.title}</h3>
              <p className="lp-trail__text">{t.body}</p>
              {t.sites && <p className="lp-trail__sites">{t.sites}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Products() {
  return (
    <section className="lp-section" aria-labelledby="products">
      <div className="lp-wrap">
        <SectionHead
          id="products"
          title="Three flagship passports"
          lede="Each sample carries the full Chem-X v1.0 body: six EF 3.1 categories, BPDM identifiers, a did:web Material ID and a hash-chained audit trail."
        />
        <div className="lp-products">
          <a href={sampleUrl(FEATURED.slug)} target="_blank" rel="noreferrer" className="lp-panel lp-featured">
            <div className="lp-featured__media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={FEATURED.image} alt="" />
            </div>
            <div className="lp-featured__body">
              <div className="lp-featured__top">
                <span className="lp-tag">{FEATURED.badge}</span>
                <span className="lp-product__grade">{FEATURED.grade}</span>
              </div>
              <h3 className="lp-featured__name">{FEATURED.name}</h3>
              <div className="lp-featured__row">
                <p className="lp-product__pcf">
                  <strong>{fmtNum(FEATURED.pcf)}</strong>
                  <span className="lp-unit">kg CO₂e/kg</span>
                </p>
                <p className="lp-product__meta">{FEATURED.meta}</p>
              </div>
              <ul className="lp-product__bullets">
                {FEATURED.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <span className="lp-textlink">
                Open passport
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            </div>
          </a>

          <div className="lp-products__side">
            {SECONDARY.map((f) => (
              <a key={f.slug} href={sampleUrl(f.slug)} target="_blank" rel="noreferrer" className="lp-panel lp-compact">
                <span className="lp-compact__thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.image} alt="" />
                </span>
                <span className="lp-compact__body">
                  <span className="lp-compact__top">
                    <span className="lp-tag">{f.badge}</span>
                  </span>
                  <span className="lp-compact__name">{f.name}</span>
                  <span className="lp-product__grade">{f.grade}</span>
                  <span className="lp-product__pcf">
                    <strong>{fmtNum(f.pcf)}</strong>
                    <span className="lp-unit">kg CO₂e/kg</span>
                  </span>
                  <span className="lp-product__meta">{f.meta}</span>
                  <span className="lp-compact__bullets">{f.bullets.join(' · ')}</span>
                </span>
                <ArrowUpRight className="lp-compact__chev h-4 w-4" aria-hidden />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function Trust() {
  return (
    <section className="lp-section" aria-labelledby="trust">
      <div className="lp-wrap lp-trust">
        <div className="lp-trust__intro">
          <h2 className="lp-head__title" id="trust">
            Anchored to the standards regulators already trust
          </h2>
          <p className="lp-head__lede">
            Built once against open standards, then tested across the EU regulatory matrix and the BIS, IZA and
            ICMM private rails.
          </p>
        </div>
        <dl className="lp-panel lp-pillars">
          {PILLARS.map((p) => (
            <div key={p.title} className="lp-pillar">
              <dt className="lp-pillar__title">{p.title}</dt>
              <dd className="lp-pillar__body">
                {p.body}
                <span className="lp-ident lp-pillar__ident">{p.ident}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="lp-wrap">
        <div className="lp-standards">
          <p className="lp-label">Standards and certifications</p>
          <ul>
            {STANDARDS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function SignIn() {
  return (
    <section className="lp-signin" aria-labelledby="signin">
      <div className="lp-wrap lp-signin__grid">
        <div className="lp-signin__visual">
          <TrailDiagram />
          <p className="lp-signin__caption">
            Every mine and smelter is a BPDM site under one legal entity,{' '}
            <span className="lp-ident">{HZL_BPNL}</span>. A passport resolves back through all of them.
          </p>
        </div>

        <div className="lp-panel lp-signin__card">
          <div className="lp-signin__head">
            <h2 className="lp-signin__title" id="signin">
              Sign in to C6 Trail
            </h2>
            <p className="lp-signin__sub">Choose a demo role. You land on the surface that role uses every day.</p>
          </div>
          <p className="lp-divider">
            <span>Demo roles</span>
          </p>
          <form method="post" action="/api/auth/sign-in" className="lp-roles">
            {DEMO_ROLES.map((r) => {
              const Icon = r.icon
              return (
                <button key={r.id} type="submit" name="role" value={r.id} className="lp-role">
                  <span className="lp-role__icon">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="lp-role__text">
                    <span className="lp-role__label">{r.label}</span>
                    <span className="lp-role__tag">{r.tag}</span>
                  </span>
                  <span className="lp-role__dest">{DEFAULT_LANDING[r.id]}</span>
                  <ArrowRight className="lp-role__chev h-4 w-4" aria-hidden />
                </button>
              )
            })}
          </form>
          <p className="lp-roles__hint">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Demo mode, no credentials needed. Production sign-in is OIDC against Microsoft Entra. Your role is
              kept in a cookie; sign out from the console to come back here.
            </span>
          </p>
        </div>
      </div>
    </section>
  )
}

/**
 * Static schematic of the trail: five mines feed a shared concentrate line,
 * four smelters cast from it, and every cast resolves to one passport under
 * the legal entity's DID. No mine-to-smelter routing is implied. EcoZen's
 * smelter (Chanderiya) carries the accent path.
 */
function TrailDiagram() {
  const W = 520
  const H = 400
  const mx = 128 // mine dot x
  const bus1 = 196 // concentrate bus x
  const sx = 296 // smelter dot x
  const px = 452 // passport node x
  const mineY = MINES.map((_, i) => 72 + i * 64)
  const smelterY = SMELTERS.map((_, i) => 104 + i * 64)
  const py = 200
  const minTop = mineY[0] ?? 72
  const minBot = mineY[mineY.length - 1] ?? 328
  return (
    <svg
      className="lp-diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Five Hindustan Zinc mines feed four smelters; every cast resolves to one passport on the legal entity's did:web identity."
    >
      <text className="lp-diagram__col" x={mx} y={28} textAnchor="end">
        Mines
      </text>
      <text className="lp-diagram__col" x={sx} y={28} textAnchor="middle">
        Smelters
      </text>
      <text className="lp-diagram__col" x={px} y={28} textAnchor="middle">
        Passport
      </text>

      {/* Mines → concentrate bus */}
      {mineY.map((y) => (
        <path key={`m${y}`} d={`M${mx} ${y} H${bus1}`} className="lp-diagram__wire" />
      ))}
      <path d={`M${bus1} ${minTop} V${minBot}`} className="lp-diagram__wire" />

      {/* Bus → smelters → passport */}
      {smelterY.map((y, i) => (
        <g key={`s${y}`}>
          <path d={`M${bus1} ${y} H${sx}`} className="lp-diagram__wire" />
          <path
            d={`M${sx} ${y} C ${sx + 80} ${y}, ${px - 90} ${py}, ${px - 22} ${py}`}
            className={i === 0 ? 'lp-diagram__wire is-accent' : 'lp-diagram__wire'}
          />
        </g>
      ))}

      {mineY.map((y, i) => (
        <g key={`ml${y}`}>
          <circle cx={mx} cy={y} r={4} className="lp-diagram__mine" />
          <text className="lp-diagram__label" x={mx - 12} y={y + 4} textAnchor="end">
            {MINES[i]}
          </text>
        </g>
      ))}
      {smelterY.map((y, i) => (
        <g key={`sl${y}`}>
          <rect x={sx - 5} y={y - 5} width={10} height={10} rx={2} className="lp-diagram__smelter" />
          <text className="lp-diagram__label" x={sx} y={y - 12} textAnchor="middle">
            {SMELTERS[i]}
          </text>
        </g>
      ))}

      <rect x={px - 22} y={py - 22} width={44} height={44} rx={10} className="lp-diagram__passport" />
      <path
        d={`M${px - 8} ${py} l5 5 l11 -11`}
        className="lp-diagram__check"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text className="lp-diagram__label" x={px} y={py + 42} textAnchor="middle">
        did:web
      </text>
      <text className="lp-diagram__sub" x={px} y={py + 58} textAnchor="middle">
        ?dpp=&lt;uuid&gt;
      </text>
    </svg>
  )
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer__inner">
        <div className="lp-footer__brand">
          <BrandMark size={20} />
          <span>C6 Trail · Vedanta · Hindustan Zinc</span>
        </div>
        <div className="lp-footer__meta">
          <span>
            Issuer BPNL <span className="lp-ident">{HZL_BPNL}</span>
          </span>
          <span>EU ESPR deadline 18 Feb 2027</span>
          <span>Schema v1.0</span>
          <a href={sampleUrl('ecozen')} target="_blank" rel="noreferrer">
            Sample passport
          </a>
        </div>
      </div>
    </footer>
  )
}

// ── Styles (local to the landing; obsidian tokens only) ─────────────────

const LANDING_CSS = `
.lp {
  min-height: 100vh;
  background: var(--surface-page);
  color: var(--fg-default);
  font-family: var(--font-body);
  overflow-x: clip;
}
.lp a { text-underline-offset: 3px; }
.lp-wrap { max-width: 1160px; margin: 0 auto; padding: 0 32px; }
@media (max-width: 640px) { .lp-wrap { padding: 0 20px; } }

.lp-ident { font-family: var(--font-mono); font-size: 0.9em; letter-spacing: -0.01em; color: var(--fg-muted); }
.lp-break { overflow-wrap: anywhere; }
.lp-label { margin: 0; font-size: var(--text-xs); font-weight: 500; color: var(--fg-subtle); }
.lp-unit { font-size: var(--text-sm); font-weight: 500; color: var(--fg-subtle); letter-spacing: 0; }
.lp-tag {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--fg-muted);
  white-space: nowrap;
}
.lp-panel {
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-xl);
}
.lp-textlink {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-accent);
}
a.lp-textlink:hover { text-decoration: underline; }

/* Buttons */
.lp-btn {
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
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-standard),
    border-color var(--motion-fast) var(--ease-standard),
    color var(--motion-fast) var(--ease-standard);
}
.lp-btn:focus-visible, .lp-role:focus-visible, .lp-featured:focus-visible, .lp-compact:focus-visible {
  outline: none;
  box-shadow: var(--shadow-focus);
}
.lp-btn--primary { background: var(--color-accent); color: var(--fg-on-accent); border: 1px solid transparent; }
.lp-btn--primary:hover { background: var(--color-accent-hover); }
.lp-btn--outline { background: transparent; color: var(--fg-default); border: 1px solid var(--surface-border-strong); }
.lp-btn--outline:hover { background: var(--surface-hover); }
.lp-btn--sm { height: 32px; padding: 0 12px; font-size: var(--text-sm); }
.lp-btn--lg { height: 44px; padding: 0 20px; font-size: 15px; border-radius: 10px; }

/* Topbar */
.lp-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--surface-page);
  border-bottom: 1px solid var(--surface-divider);
}
.lp-topbar__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
  padding: 0 28px;
}
@media (max-width: 640px) { .lp-topbar__inner { padding: 0 16px; } }
.lp-brand { display: inline-flex; align-items: center; gap: 10px; color: var(--fg-default); }
.lp-brand__text { display: flex; flex-direction: column; line-height: 1.15; }
.lp-brand__text strong { font-family: var(--font-display); font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
.lp-brand__text span { font-size: var(--text-label); color: var(--fg-subtle); letter-spacing: 0.02em; }
.lp-topbar__right { display: flex; align-items: center; gap: 16px; }
.lp-topbar__link { font-size: var(--text-sm); color: var(--fg-muted); transition: color var(--motion-fast) var(--ease-standard); }
.lp-topbar__link:hover { color: var(--fg-default); }
@media (max-width: 480px) { .lp-topbar__link { display: none; } }

/* Hero */
.lp-hero { padding: 104px 0 56px; }
.lp-hero__inner { max-width: 820px; margin: 0 auto; padding: 0 24px; text-align: center; }
.lp-kicker { margin: 0; font-size: var(--text-sm); font-weight: 500; color: var(--fg-subtle); }
.lp-hero__title {
  margin: 18px 0 0;
  font-family: var(--font-display);
  font-size: clamp(40px, 6vw, 64px);
  font-weight: 600;
  line-height: 1.04;
  letter-spacing: -0.03em;
  color: var(--fg-headline);
  text-wrap: balance;
}
.lp-hero__title span { display: block; color: var(--fg-subtle); }
.lp-hero__lede {
  margin: 24px auto 0;
  max-width: 56ch;
  font-size: 17px;
  line-height: 1.65;
  color: var(--fg-muted);
  text-wrap: pretty;
}
.lp-hero__cta { margin-top: 32px; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
.lp-hero__note { margin: 18px 0 0; font-size: var(--text-sm); color: var(--fg-subtle); }
.lp-hero__note a { color: var(--color-accent); font-weight: 600; }
.lp-hero__note a:hover { text-decoration: underline; }
@media (max-width: 640px) {
  .lp-hero { padding: 64px 0 40px; }
  .lp-hero__title { letter-spacing: -0.025em; }
  .lp-hero__lede { font-size: 16px; }
  .lp-hero__cta > *, .lp-hero__cta form button { width: 100%; }
}

/* Specimen */
.lp-specimen-wrap { padding-bottom: 24px; }
.lp-specimen { overflow: hidden; box-shadow: var(--elev-3); }
.lp-specimen__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--surface-divider);
}
.lp-specimen__name { margin: 0; font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.lp-specimen__sub { margin: 2px 0 0; font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-specimen__grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.1fr) minmax(0, 1fr);
}
.lp-specimen__grid > * + * { border-left: 1px solid var(--surface-divider); }
.lp-specimen__media { background: var(--surface-recessed); min-height: 240px; }
.lp-specimen__media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.lp-specimen__carbon { padding: 22px 22px 20px; }
.lp-specimen__value { margin: 6px 0 0; display: flex; align-items: baseline; gap: 8px; }
.lp-specimen__value > span:first-child {
  font-family: var(--font-display);
  font-size: 52px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.035em;
  color: var(--fg-headline);
  font-variant-numeric: tabular-nums;
}
.lp-bars { margin-top: 18px; display: grid; gap: 9px; }
.lp-bar {
  display: grid;
  grid-template-columns: minmax(0, 132px) minmax(0, 1fr) 32px;
  gap: 10px;
  align-items: center;
  font-size: var(--text-xs);
}
.lp-bar__label { color: var(--fg-subtle); line-height: 1.3; }
.lp-bar__track { height: 6px; border-radius: var(--radius-pill); background: var(--surface-hover); overflow: hidden; }
.lp-bar__fill { display: block; height: 100%; border-radius: var(--radius-pill); background: var(--chart-4); opacity: 0.55; }
.lp-bar__fill.is-accent { background: var(--color-accent); opacity: 1; }
.lp-bar__value { text-align: right; font-weight: 600; color: var(--fg-muted); font-variant-numeric: tabular-nums; }
.lp-facts {
  margin: 20px 0 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid var(--surface-divider);
  padding-top: 14px;
}
.lp-facts dt { font-size: var(--text-label); color: var(--fg-subtle); }
.lp-facts dd { margin: 3px 0 0; font-size: var(--text-base); font-weight: 600; color: var(--fg-default); font-variant-numeric: tabular-nums; }
.lp-specimen__ids { padding: 22px 22px 20px; display: flex; flex-direction: column; justify-content: space-between; gap: 18px; }
.lp-specimen__ids dl { margin: 0; display: grid; gap: 14px; }
.lp-specimen__ids dt { font-size: var(--text-label); color: var(--fg-subtle); }
.lp-specimen__ids dd { margin: 3px 0 0; font-size: var(--text-xs); line-height: 1.5; color: var(--fg-default); }
@media (max-width: 960px) {
  .lp-specimen__grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .lp-specimen__media { grid-column: 1 / -1; aspect-ratio: 16 / 7; min-height: 0; }
  .lp-specimen__grid > .lp-specimen__carbon { border-left: 0; border-top: 1px solid var(--surface-divider); }
  .lp-specimen__grid > .lp-specimen__ids { border-top: 1px solid var(--surface-divider); }
}
@media (max-width: 640px) {
  .lp-specimen__grid { grid-template-columns: minmax(0, 1fr); }
  .lp-specimen__media { aspect-ratio: 16 / 9; }
  .lp-specimen__grid > .lp-specimen__ids { border-left: 0; }
  .lp-specimen__head { padding: 14px 16px; }
  .lp-specimen__carbon, .lp-specimen__ids { padding: 18px 16px; }
  .lp-bar { grid-template-columns: minmax(0, 104px) minmax(0, 1fr) 30px; }
}

/* Context facts */
.lp-context {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px 32px;
  padding-top: 20px;
  padding-bottom: 8px;
}
.lp-context__caption { margin: 0; font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-context__list { margin: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px 32px; }
.lp-context__list > div { display: flex; align-items: baseline; gap: 8px; }
.lp-context__list dd {
  margin: 0;
  order: 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--fg-default);
  font-variant-numeric: tabular-nums;
}
.lp-context__list dt { order: 1; font-size: var(--text-sm); color: var(--fg-subtle); }

/* Sections */
.lp-section { padding: 112px 0 0; }
.lp-head { max-width: 680px; margin: 0 auto 40px; text-align: center; scroll-margin-top: 88px; }
.lp-head__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(28px, 3.4vw, 38px);
  font-weight: 600;
  line-height: 1.12;
  letter-spacing: -0.025em;
  color: var(--fg-headline);
  text-wrap: balance;
}
.lp-head__lede { margin: 14px auto 0; max-width: 60ch; font-size: 15px; line-height: 1.65; color: var(--fg-muted); text-wrap: pretty; }
@media (max-width: 640px) { .lp-section { padding-top: 80px; } .lp-head { margin-bottom: 28px; } }

/* Measures table */
.lp-measures { overflow: hidden; }
.lp-measures__row {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) minmax(0, 1.6fr) 96px 56px;
  gap: 16px;
  align-items: center;
  padding: 15px 22px;
  border-bottom: 1px solid var(--surface-divider);
  font-size: var(--text-sm);
}
.lp-measures__row--head {
  padding-top: 11px;
  padding-bottom: 11px;
  background: var(--surface-recessed);
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--fg-subtle);
}
.lp-measures__row--head span:nth-child(n + 4) { text-align: right; }
.lp-measures__cat { display: flex; align-items: center; gap: 12px; font-weight: 550; color: var(--fg-default); }
.lp-code {
  display: inline-flex;
  justify-content: center;
  min-width: 46px;
  padding: 3px 0;
  border-radius: var(--radius-xs);
  background: var(--color-accent-soft);
  font-family: var(--font-mono);
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--color-accent);
}
.lp-measures__val { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.lp-measures__val strong {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--fg-headline);
  font-variant-numeric: tabular-nums;
}
.lp-measures__method { font-size: var(--text-xs); line-height: 1.5; color: var(--fg-subtle); }
.lp-measures__num { text-align: right; font-weight: 550; color: var(--fg-muted); font-variant-numeric: tabular-nums; }
.lp-mobile-label { display: none; }
.lp-measures__foot { margin: 0; padding: 13px 22px; font-size: var(--text-xs); line-height: 1.5; color: var(--fg-subtle); }
@media (max-width: 860px) {
  .lp-measures__row--head { display: none; }
  .lp-measures__row {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px 16px;
    padding: 16px 18px;
  }
  .lp-measures__cat { grid-column: 1 / -1; }
  .lp-measures__val { grid-column: 1 / -1; }
  .lp-measures__method { grid-column: 1 / -1; }
  .lp-measures__num { text-align: left; font-size: var(--text-xs); }
  .lp-mobile-label { display: inline; font-weight: 500; color: var(--fg-subtle); }
}

/* Trail */
.lp-trail {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 28px;
}
.lp-trail__marker { position: relative; display: flex; align-items: center; margin-bottom: 18px; }
.lp-trail__dot {
  position: relative;
  z-index: 1;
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
.lp-trail__step:last-child .lp-trail__dot { border-color: var(--color-accent); color: var(--color-accent); }
.lp-trail__line { flex: 1; height: 1px; margin-left: 10px; background: var(--surface-border); }
.lp-trail__step:last-child .lp-trail__line { display: none; }
.lp-trail__step-label { margin: 0; font-size: var(--text-xs); font-weight: 600; color: var(--color-trail-amber); }
.lp-trail__title {
  margin: 6px 0 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--fg-headline);
}
.lp-trail__text { margin: 8px 0 0; font-size: var(--text-sm); line-height: 1.65; color: var(--fg-muted); }
.lp-trail__sites { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid var(--surface-divider); font-size: var(--text-xs); line-height: 1.6; color: var(--fg-subtle); }
@media (max-width: 960px) { .lp-trail { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 36px 28px; } }
@media (max-width: 560px) {
  .lp-trail { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .lp-trail__line { display: none; }
}

/* Products */
.lp-products { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 20px; }
.lp-products__side { display: grid; gap: 20px; }
.lp-featured, .lp-compact {
  color: inherit;
  transition: border-color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.lp-featured:hover, .lp-compact:hover { border-color: var(--surface-border-strong); background: var(--surface-recessed); }
.lp-featured { display: flex; flex-direction: column; overflow: hidden; }
.lp-featured__media { aspect-ratio: 16 / 8; background: var(--surface-recessed); border-bottom: 1px solid var(--surface-divider); overflow: hidden; }
.lp-featured__media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.lp-featured__body { padding: 22px 24px 22px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.lp-featured__top, .lp-compact__top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.lp-featured__name {
  margin: 4px 0 0;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--fg-headline);
}
.lp-featured__row { display: flex; align-items: baseline; gap: 6px 16px; flex-wrap: wrap; }
.lp-featured .lp-textlink { margin-top: auto; padding-top: 6px; }
.lp-featured:hover .lp-textlink { text-decoration: underline; }
.lp-product__grade { font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-product__pcf { margin: 0; display: inline-flex; align-items: baseline; gap: 6px; }
.lp-product__pcf strong {
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 1.1;
  color: var(--fg-headline);
  font-variant-numeric: tabular-nums;
}
.lp-product__meta { margin: 0; font-size: var(--text-sm); color: var(--fg-muted); }
.lp-product__bullets { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.lp-product__bullets li {
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--surface-divider);
  font-size: var(--text-xs);
  color: var(--fg-muted);
}
.lp-compact { position: relative; display: flex; gap: 18px; padding: 18px; }
.lp-compact__thumb {
  flex-shrink: 0;
  width: 112px;
  height: 112px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid var(--surface-divider);
  background: var(--surface-recessed);
}
.lp-compact__thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.lp-compact__body { min-width: 0; display: flex; flex-direction: column; gap: 4px; padding-right: 20px; }
.lp-compact__name {
  margin-top: 6px;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.015em;
  color: var(--fg-headline);
}
.lp-compact .lp-product__pcf { margin-top: 6px; }
.lp-compact .lp-product__pcf strong { font-size: 24px; }
.lp-compact__bullets { margin-top: 4px; font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-compact__chev { position: absolute; top: 18px; right: 18px; color: var(--fg-subtle); transition: color var(--motion-fast) var(--ease-standard); }
.lp-compact:hover .lp-compact__chev { color: var(--color-accent); }
@media (max-width: 960px) { .lp-products { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) {
  .lp-compact { gap: 14px; padding: 16px; }
  .lp-compact__thumb { width: 72px; height: 72px; }
  .lp-featured__body { padding: 18px; }
  .lp-featured__name { font-size: 22px; }
}

/* Trust */
.lp-trust { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 56px; align-items: start; }
.lp-trust__intro { position: sticky; top: 96px; }
.lp-trust__intro .lp-head__lede { margin-left: 0; }
.lp-pillars { margin: 0; overflow: hidden; }
.lp-pillar {
  display: grid;
  grid-template-columns: minmax(0, 170px) minmax(0, 1fr);
  gap: 20px;
  padding: 20px 22px;
}
.lp-pillar + .lp-pillar { border-top: 1px solid var(--surface-divider); }
.lp-pillar__title { font-family: var(--font-display); font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: var(--fg-headline); }
.lp-pillar__body { margin: 0; font-size: var(--text-sm); line-height: 1.65; color: var(--fg-muted); }
.lp-pillar__ident { display: block; margin-top: 8px; font-size: var(--text-xs); color: var(--fg-subtle); overflow-wrap: anywhere; }
.lp-standards { margin-top: 40px; padding-top: 24px; border-top: 1px solid var(--surface-divider); }
.lp-standards ul { margin: 12px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.lp-standards li {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--surface-border);
  font-size: var(--text-xs);
  color: var(--fg-muted);
}
@media (max-width: 960px) {
  .lp-trust { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .lp-trust__intro { position: static; text-align: center; }
  .lp-trust__intro .lp-head__lede { margin-left: auto; }
}
@media (max-width: 560px) {
  .lp-pillar { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 18px; }
}

/* Sign in (split) */
.lp-signin { margin-top: 112px; padding: 88px 0; border-top: 1px solid var(--surface-divider); background: var(--surface-canvas); }
.lp-signin__grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 440px); gap: 64px; align-items: center; }
.lp-signin__visual { display: flex; flex-direction: column; align-items: center; gap: 20px; }
.lp-signin__caption { margin: 0; max-width: 44ch; text-align: center; font-size: var(--text-sm); line-height: 1.6; color: var(--fg-subtle); }
.lp-diagram { display: block; width: 100%; max-width: 540px; height: auto; }
.lp-diagram__col { font-family: var(--font-body); font-size: 11px; font-weight: 600; fill: var(--fg-subtle); letter-spacing: 0.04em; }
.lp-diagram__label { font-family: var(--font-body); font-size: 12px; fill: var(--fg-muted); }
.lp-diagram__sub { font-family: var(--font-mono); font-size: 10.5px; fill: var(--fg-subtle); }
.lp-diagram__wire { fill: none; stroke: var(--surface-border-strong); stroke-width: 1; }
.lp-diagram__wire.is-accent { stroke: var(--color-accent); stroke-width: 1.5; }
.lp-diagram__mine { fill: var(--chart-4); }
.lp-diagram__smelter { fill: var(--color-trail-amber); }
.lp-diagram__passport { fill: var(--color-accent-soft); stroke: var(--color-accent); stroke-width: 1.5; }
.lp-diagram__check { stroke: var(--color-accent); stroke-width: 2; }
.lp-signin__card { padding: 30px 28px 24px; box-shadow: var(--elev-3); scroll-margin-top: 88px; }
.lp-signin__head { text-align: center; }
.lp-signin__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--fg-headline);
  scroll-margin-top: 120px;
}
.lp-signin__sub { margin: 6px auto 0; max-width: 34ch; font-size: var(--text-sm); line-height: 1.5; color: var(--fg-subtle); }
.lp-divider { display: flex; align-items: center; gap: 12px; margin: 22px 0 14px; font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-divider::before, .lp-divider::after { content: ''; flex: 1; height: 1px; background: var(--surface-border); }
.lp-roles { display: grid; gap: 8px; }
.lp-role {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--surface-border);
  background: var(--surface-page);
  text-align: left;
  cursor: pointer;
  color: var(--fg-default);
  transition: background var(--motion-fast) var(--ease-standard), border-color var(--motion-fast) var(--ease-standard);
}
.lp-role:hover { background: var(--surface-hover); border-color: var(--surface-border-strong); }
.lp-role__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  background: var(--surface-recessed);
  border: 1px solid var(--surface-divider);
  color: var(--fg-muted);
  transition: color var(--motion-fast) var(--ease-standard);
}
.lp-role:hover .lp-role__icon { color: var(--color-accent); }
.lp-role__text { min-width: 0; flex: 1; display: flex; flex-direction: column; line-height: 1.3; }
.lp-role__label { font-size: var(--text-base); font-weight: 600; }
.lp-role__tag { font-size: var(--text-xs); color: var(--fg-subtle); }
.lp-role__dest { font-family: var(--font-mono); font-size: var(--text-label); color: var(--fg-subtle); white-space: nowrap; }
.lp-role__chev { flex-shrink: 0; color: var(--fg-subtle); transition: color var(--motion-fast) var(--ease-standard); }
.lp-role:hover .lp-role__chev { color: var(--color-accent); }
.lp-roles__hint { margin: 16px 0 0; display: flex; gap: 8px; font-size: var(--text-xs); line-height: 1.55; color: var(--fg-subtle); }
@media (max-width: 960px) {
  .lp-signin__grid { grid-template-columns: minmax(0, 1fr); gap: 40px; }
  .lp-signin__card { order: -1; width: 100%; max-width: 480px; margin: 0 auto; }
  .lp-diagram { max-width: 460px; }
}
@media (max-width: 640px) {
  .lp-signin { margin-top: 80px; padding: 56px 0; }
  .lp-signin__visual { display: none; }
  .lp-signin__card { padding: 24px 16px 20px; }
}
@media (max-width: 400px) { .lp-role__dest { display: none; } }

/* Footer */
.lp-footer { border-top: 1px solid var(--surface-divider); }
.lp-footer__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  padding-top: 22px;
  padding-bottom: 26px;
  font-size: var(--text-xs);
  color: var(--fg-subtle);
}
.lp-footer__brand { display: inline-flex; align-items: center; gap: 8px; color: var(--fg-muted); }
.lp-footer__meta { display: flex; flex-wrap: wrap; gap: 8px 20px; }
.lp-footer__meta a { color: var(--fg-muted); }
.lp-footer__meta a:hover { color: var(--fg-default); text-decoration: underline; }
`
