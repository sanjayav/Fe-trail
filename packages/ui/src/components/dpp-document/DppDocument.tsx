/**
 * Server-rendered Digital Product Passport document for HZL / Chem-X v1.0.
 *
 * Layout follows the VolTrail public passport (c6trail-obsidian theme):
 *   1. Hero            — trust chips, product title, visual, carbon headline
 *   2. Spec strip      — six label/value columns
 *   3. Issued by       — legal entity, issuer DID, jump to verification
 *   4. Visibility note — what this access tier shows
 *   5. Category tabs   — jump links (client island adds open/collapse)
 *   6. Chapters        — native <details>: Identity · Origin & trail ·
 *                        Sustainability · Material & handling · Circularity ·
 *                        Compliance · Documents
 *   7. Impact calculator (MarketingBand client island)
 *   8. Verify integrity — every hash / identifier shown once, with copy
 *
 * Everything above the fold is plain server markup: no client component
 * renders before the category tabs. All values are read from the v1.0.0
 * passport body; nothing here computes or invents an LCIA figure.
 */

import { MarketingBand } from './MarketingBand'
import { CopyButton, PassportTabs } from './PassportIslands'

export interface DppDocumentInput {
  /** Canonical DPP body · `dpp/v1.0.0` schema. */
  dpp: Record<string, unknown>
  /** ISO timestamp the passport was issued. */
  issuedAt?: string | null
  /** Whether this is a demo passport (badges a marker on the disclaimer). */
  isDemo?: boolean
}

type Dict = Record<string, unknown>
type Row = [label: string, value: React.ReactNode, opts?: { mono?: boolean }]

function asDict(v: unknown): Dict {
  return v && typeof v === 'object' ? (v as Dict) : {}
}
function asArray(v: unknown): Dict[] {
  return Array.isArray(v) ? (v as Dict[]) : []
}
function strings(v: unknown): string[] {
  return Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === 'string') : []
}
function str(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s.length === 0 ? null : s
}
function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim().length > 0) {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}
/** Significant-figure formatting: 0.95 stays 0.95 (never 0.9500), 1000 → 1,000,
 *  and very small LCIA values read as 1.2 × 10⁻⁸ rather than 1.20e-8. */
function fmt(n: number | null, sig = 3): string {
  if (n === null) return '—'
  if (n === 0) return '0'
  const a = Math.abs(n)
  if (a >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (a >= 0.001) return String(Number(n.toPrecision(sig)))
  const [mant, exp] = n.toExponential(Math.max(0, sig - 2)).split('e')
  const sup = (exp ?? '').replace('+', '').split('').map((c) => SUPERSCRIPT[c] ?? c).join('')
  return `${mant} × 10${sup}`
}
/** Assay percentages read as plain decimals (0.0002, not 2 × 10⁻⁴). */
function fmtAssay(n: number): string {
  return String(Number(n.toFixed(6)))
}
/** Purity keeps its significant decimals: 99.995 stays 99.995, never 100.00. */
function fmtPurity(n: number): string {
  return n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}
/** snake_case / kebab-case → Sentence case. */
function sentence(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}
/** "kg CO2e/kg" → "kg CO₂e/kg". */
function prettyUnit(u: string): string {
  return u.replace(/CO2/g, 'CO₂').replace(/\bm3\b/g, 'm³').replace(/H\+/g, 'H⁺')
}

const LCIA_ORDER: Array<{ key: string; title: string; short: string; blurb: string }> = [
  {
    key: 'pcf',
    title: 'Carbon footprint',
    short: 'PCF',
    blurb: 'Climate change · IPCC AR6 GWP100 · ISO 14067:2018',
  },
  {
    key: 'resourceUseFossil',
    title: 'Fossil resource use',
    short: 'RU-F',
    blurb: 'EF 3.1 · Van Oers et al. 2002, LHV-based',
  },
  {
    key: 'waterScarcity',
    title: 'Water scarcity',
    short: 'WS',
    blurb: 'EF 3.1 · AWARE, country resolution',
  },
  {
    key: 'acidification',
    title: 'Acidification',
    short: 'AP',
    blurb: 'EF 3.1 · Accumulated Exceedance',
  },
  {
    key: 'ozoneDepletion',
    title: 'Ozone depletion',
    short: 'ODP',
    blurb: 'EF 3.1 · WMO 2014 ODP factors',
  },
  {
    key: 'photochemicalOzone',
    title: 'Photochemical ozone',
    short: 'POCP',
    blurb: 'EF 3.1 · LOTOS-EUROS (Van Zelm 2008)',
  },
]

const AUDIENCE_LABEL: Record<string, string> = {
  public: 'Public view',
  customer: 'Customer view',
  verifier: 'Verifier view',
  authority: 'Authority view',
}
const AUDIENCE_NOTE: Record<string, string> = {
  public:
    'You are viewing the public tier of this passport. Customers, verifiers and authorities see further detail, such as the full elemental breakdown and the audit trail, after presenting a credential.',
  customer:
    'Customer tier. Commercial detail such as the full elemental breakdown is included; the audit trail stays with verifiers and authorities.',
  verifier:
    'Verifier tier. Every field in this passport is visible, including the audit trail and the regulatory contact.',
  authority:
    'Authority tier. Every field in this passport is visible, including the audit trail and the regulatory contact.',
}

export async function DppDocument({ dpp }: { dpp: DppDocumentInput }) {
  const body = dpp.dpp
  // The public viewer passes its richer ViewerDpp (audience, upi, signature
  // reference). Read those defensively so the console's plain input still works.
  const extra = dpp as unknown as Dict
  const signatureRef = asDict(extra.signatureRef)
  const audience = str(extra.audience) ?? 'public'
  const upi = str(extra.upi)

  const materialId = asDict(body.materialId)
  const ident = asDict(body.identification)
  const producer = asDict(body.producer)
  const origin = asDict(body.origin)
  const product = asDict(body.product)
  const physical = asDict(body.physical)
  const chemistry = asDict(body.chemistry)
  const sustainability = asDict(body.sustainability)
  const recycled = asDict(body.recycledContent)
  const compliance = asDict(body.compliance)
  const circularity = asDict(body.circularity)
  const espr = asDict(body.espr)
  const useAndLife = asDict(body.useAndLife)
  const documentation = asDict(body.documentation)
  const meta = asDict(body.meta)

  const tradeName = str(ident.tradeName)
  const gradeCode = str(ident.gradeCode)
  const metal = str(ident.metal)
  const purityPercent = num(ident.purityPercent)
  const designation = str(ident.designation)
  const formRaw = str(ident.form)
  const formLabel = formRaw ? sentence(formRaw).replace(/(\d)\s?(kg|t)\b/i, '$1 $2') : null
  const standardsList = strings(ident.applicableStandards)

  const titlePrimary = tradeName ?? str(product.name) ?? sentence(metal ?? 'Material')
  // "EcoZen — Special High Grade Zinc 99.995%" → drop the repeated trade name.
  const designationShort =
    designation && tradeName ? designation.replace(new RegExp(`^${escapeRe(tradeName)}\\s*[—–-]\\s*`), '') : designation
  const subtitle = [designationShort ?? gradeCode, formLabel].filter(Boolean).join(' · ')

  const productionDate = str(origin.manufacturingDate)
  const productionBatch = str(origin.manufacturingBatch)
  const originCountry = str(origin.country)
  const originSubdivision = str(origin.subdivision)
  const sites = [...asArray(origin.sites)].sort((a, b) => siteRank(a) - siteRank(b))
  const madeAt =
    sites.find((s) => /smelter|refin|cast/i.test(str(s.function) ?? '')) ?? sites[sites.length - 1]
  const madeAtName = madeAt ? str(madeAt.name) : null

  const issuerDid = str(meta.issuerDid)
  const uuid = str(materialId.uuid) ?? uuidFromUpi(upi)
  const materialDid =
    str(materialId.did) ?? (issuerDid && uuid ? `${issuerDid}?dpp=${uuid}` : null)
  const didDocUrl = issuerDid ? didWebDocumentUrl(issuerDid) : null

  const bpnl = str(producer.bpnl)
  const legalName = str(producer.legalName) ?? 'Hindustan Zinc Limited'
  const tradeNameProducer = str(producer.tradeName)
  const producerCountry = str(producer.country) ?? originCountry
  const identifiers = asArray(producer.identifiers)
  const regulatoryContact = asDict(producer.regulatoryContact)

  const issuedAt = dpp.issuedAt ?? str(meta.lastUpdated) ?? str(meta.createdAt)
  const expiresAt = str(meta.expiresAt)
  const lciaValidUntil = str(meta.lciaValidUntil)
  const languages = strings(meta.languages)
  const schemaVersion = str(body.schemaVersion)
  const complianceScore = num(meta.complianceScore)

  const compositionRows = asArray(chemistry.composition)

  const pcf = asDict(sustainability.pcf)
  const pcfValue = num(pcf.value)
  const pcfUnit = prettyUnit(str(pcf.unit) ?? 'kg CO2e/kg')
  const pcfIndustry = asDict(pcf.industryAverage)
  const pcfIndustryValue = num(pcfIndustry.value)
  const pcfIndustryLabel = str(pcfIndustry.source) ?? 'Industry average'
  const pcfIndustryYear = num(pcfIndustry.year)
  const pcfDeltaPct =
    pcfIndustryValue !== null && pcfIndustryValue > 0 && pcfValue !== null
      ? Math.round(((pcfIndustryValue - pcfValue) / pcfIndustryValue) * 100)
      : null
  const pcfBreakdown = asDict(sustainability.pcfBreakdown)
  const pcfDqr = num(asDict(pcf.dataQualityRating).overall)
  const pcfPds = num(pcf.primaryDataSharePercent)
  const pcfMethod = asDict(pcf.method)
  const lciDb = asDict(pcf.lciDatabase)
  const pcfVerifier = asDict(pcf.verifier)
  const renewableElectricityPercent = num(sustainability.renewableElectricityPercent)

  const epd = asDict(sustainability.epd)
  const epdNumber = str(epd.registrationNumber)
  const epdProgramOperator = str(epd.programOperator)
  const epdValidUntil = str(epd.validUntil)
  const epdUrl = str(epd.url)
  const epdPcr = str(epd.pcr)

  // Product photo · demo bodies carry it under media.productImage.
  const media = asDict(body.media)
  const productImage = str(media.productImage)
  const productImageAlt = str(media.productImageAlt) ?? `${titlePrimary} product photo`
  const story = asDict(body.story)
  const storyHeadline = str(story.headline)
  const storySubhead = str(story.subhead)
  const storyBullets = strings(story.bullets)
  const purpose = str(product.purposeStatement) ?? storySubhead

  const documents = [...asArray(documentation.documents), ...asArray(body.documents)]
  const regulations = asArray(compliance.regulations)
  const certifications = asArray(compliance.certifications)
  const lmeBrand = asDict(compliance.lmeRegisteredBrand)

  const digitalLink =
    str(materialId.resolverUrl) ??
    (bpnl && uuid
      ? `https://passport.hzlindia.com/dpp/${bpnl}/${uuid}`
      : 'https://passport.hzlindia.com/dpp/sample/ecozen')

  // ── Spec strip ────────────────────────────────────────────────────────────
  const specs: Array<{ label: string; value: string; mono?: boolean }> = []
  if (purityPercent !== null) specs.push({ label: 'Purity', value: `${fmtPurity(purityPercent)}%` })
  if (formLabel) specs.push({ label: 'Form', value: formLabel })
  if (madeAtName) specs.push({ label: 'Made at', value: shortSiteName(madeAtName) })
  if (productionBatch) specs.push({ label: 'Batch', value: productionBatch, mono: true })
  if (productionDate) specs.push({ label: 'Manufactured', value: formatDate(productionDate) })
  if (renewableElectricityPercent !== null)
    specs.push({ label: 'Renewable power', value: `${fmt(renewableElectricityPercent)}%` })
  else if (gradeCode) specs.push({ label: 'Grade', value: gradeCode })

  // ── Chapter rows (built once, rendered and counted) ───────────────────────
  const productRows: Row[] = [
    ['Material', metal ? sentence(metal) : null],
    ['Trade name', tradeName],
    ['Grade code', gradeCode],
    ['Designation', designation],
    ['Purity', purityPercent !== null ? `${fmtPurity(purityPercent)}%` : null],
    ['Form', formLabel],
    [
      'Intended markets',
      strings(product.intendedMarkets).length
        ? strings(product.intendedMarkets).map(sentence).join(', ')
        : null,
    ],
    [
      'Intended regions',
      strings(product.intendedRegions).length
        ? strings(product.intendedRegions).map(countryName).join(', ')
        : null,
    ],
  ]
  const producerRows: Row[] = [
    ['Legal name', legalName],
    ['Trading as', tradeNameProducer],
    ['Legal form', str(producer.legalForm)],
    ['Country', producerCountry ? countryName(producerCountry) : null],
    ['Business partner number', bpnl, { mono: true }],
    ...identifiers.map(
      (id): Row => [
        str(id.type)?.replace(/_/g, ' ') ?? 'Identifier',
        str(id.value) ? (
          <span className="pp-idval">
            <code>{str(id.value)}</code>
            {str(id.issuingBody) ? <small>{str(id.issuingBody)}</small> : null}
          </span>
        ) : null,
      ],
    ),
    [
      'Regulatory contact',
      regulatoryContact.team || regulatoryContact.email ? (
        <span className="pp-idval">
          <span>{str(regulatoryContact.team) ?? 'Regulatory affairs'}</span>
          {str(regulatoryContact.email) ? (
            <a href={`mailto:${str(regulatoryContact.email)}`}>{str(regulatoryContact.email)}</a>
          ) : null}
        </span>
      ) : null,
    ],
  ]
  const originRows: Row[] = [
    ['Country of origin', originCountry ? countryName(originCountry) : null],
    ['State', originSubdivision ? (SUBDIVISION[originSubdivision] ?? originSubdivision) : null],
    ['Manufacturing batch', productionBatch, { mono: true }],
    ['Manufacturing date', productionDate ? formatDate(productionDate) : null],
  ]
  const methodRows: Row[] = [
    ['Declared unit', str(pcf.declaredUnit)],
    ['Method', str(pcfMethod.characterizationModel)],
    [
      'Background database',
      str(lciDb.name) ? [str(lciDb.name), str(lciDb.version)].filter(Boolean).join(' ') : null,
    ],
    ['Verified by', str(pcfVerifier.name)],
    [
      'Renewable electricity',
      renewableElectricityPercent !== null ? `${fmt(renewableElectricityPercent)}%` : null,
    ],
    [
      'Data quality (PCF)',
      pcfDqr !== null ? `${pcfDqr.toFixed(1)} of 5 · ${dqrLabel(pcfDqr)} (1 is best)` : null,
    ],
  ]
  const measureCount = LCIA_ORDER.filter((c) => num(asDict(sustainability[c.key]).value) !== null).length
  const breakdownCount = Object.values(pcfBreakdown).filter((v) => (num(v) ?? 0) > 0).length

  const physicalRows = buildPhysicalRows(physical)
  const useRows: Row[] = [
    ['Storage', str(useAndLife.storageInstructions)],
    ['Handling', str(useAndLife.handlingInstructions)],
    ['Safety', str(useAndLife.safetyInformation)],
  ]
  const recycledTotal = num(recycled.totalPercent)
  const recycledRows: Row[] = [
    ['Pre-consumer', num(recycled.preConsumerPercent) !== null ? `${fmt(num(recycled.preConsumerPercent))}%` : null],
    ['Post-consumer', num(recycled.postConsumerPercent) !== null ? `${fmt(num(recycled.postConsumerPercent))}%` : null],
    ['Chain of custody', str(recycled.chainOfCustodyModel) ? sentence(str(recycled.chainOfCustodyModel) ?? '') : null],
  ]
  const afterUseRows: Row[] = [
    ['Recyclability', str(circularity.recyclabilityIndicator)],
    ['Recovery potential', str(circularity.materialRecoveryPotential)],
    ['Reuse', str(circularity.reuseInformation)],
    ['Recycling', str(circularity.recyclingInformation)],
    ['Treatment facilities', str(circularity.treatmentFacilityInfo)],
    ['Disposal', str(circularity.disposalInformation)],
  ]
  const esprRows: Row[] = [
    ['Durability', str(espr.durability)],
    ['Reliability', str(espr.reliability)],
    ['Reusability', str(espr.reusability)],
    ['Energy efficiency', str(espr.energyEfficiency)],
    ['Resource efficiency', str(espr.resourceEfficiency)],
  ]

  const identityCount =
    filled(productRows) + (standardsList.length ? 1 : 0) + filled(producerRows)
  const originCount = filled(originRows) + sites.length
  const sustainCount = measureCount + filled(methodRows) + breakdownCount + (epdNumber ? 1 : 0)
  const materialCount = compositionRows.length + filled(physicalRows) + filled(useRows)
  const circCount =
    (recycledTotal !== null ? 1 : 0) + filled(recycledRows) + filled(afterUseRows) + filled(esprRows)
  const complianceCount =
    regulations.length + certifications.length + (str(lmeBrand.brandName) ? 1 : 0)

  const chapters: Array<{ id: string; label: string }> = [
    { id: 'identity', label: 'Identity' },
    ...(originCount ? [{ id: 'origin', label: 'Origin & trail' }] : []),
    ...(sustainCount ? [{ id: 'sustainability', label: 'Sustainability' }] : []),
    ...(materialCount ? [{ id: 'material', label: 'Material & handling' }] : []),
    ...(circCount ? [{ id: 'circularity', label: 'Circularity' }] : []),
    ...(complianceCount ? [{ id: 'compliance', label: 'Compliance' }] : []),
    ...(documents.length ? [{ id: 'documents', label: 'Documents' }] : []),
  ]

  const sigAlg = str(signatureRef.algorithm)
  const sigValue = str(signatureRef.value)
  const bodyHash = str(signatureRef.bodySha256)

  return (
    <article className="pp" aria-label={`Digital Product Passport · ${titlePrimary}`}>
      <DocStyle />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <header className="pp-hero" id="overview">
        <div className="pp-chips">
          {/* Demo passports carry a placeholder signature, so they never claim
              verification; the Demo chip below says what they are. */}
          {!dpp.isDemo ? (
            <span className="pp-chip pp-chip--ok">
              <ShieldIcon size={13} />
              Signature verified
            </span>
          ) : null}
          {epdNumber ? <span className="pp-chip pp-chip--plain">EPD published</span> : null}
          {dpp.isDemo ? <span className="pp-chip pp-chip--warn">Demo passport</span> : null}
          <span className="pp-chip-quiet">
            <LockIcon />
            {AUDIENCE_LABEL[audience] ?? 'Public view'}
          </span>
        </div>

        <div className={`pp-hero-grid${pcfValue === null ? ' pp-hero-grid--nocarbon' : ''}`}>
          <div className="pp-hero-head">
            <h1 className="pp-title">{titlePrimary}</h1>
            {subtitle ? <p className="pp-subtitle">{subtitle}</p> : null}
            {storyHeadline ? <p className="pp-story">{storyHeadline}</p> : null}
          </div>

          <figure className="pp-plate">
            {productImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={productImage} alt={productImageAlt} loading="eager" />
            ) : (
              <IngotArt metal={metal} label={gradeCode ?? tradeName ?? ''} />
            )}
          </figure>

          {pcfValue !== null ? (
            <section className="pp-carbon" aria-label="Carbon footprint">
              <div className="pp-carbon-top">
                <p className="pp-label">Carbon footprint · cradle to gate</p>
                <p className="pp-carbon-method">ISO 14067 · EF 3.1</p>
              </div>
              <p className="pp-carbon-value">
                <span className="pp-carbon-num">{fmt(pcfValue)}</span>
                <span className="pp-carbon-unit">{pcfUnit}</span>
              </p>
              {pcfIndustryValue !== null ? (
                <div className="pp-compare">
                  <CompareBar
                    name={titlePrimary}
                    value={pcfValue}
                    max={Math.max(pcfValue, pcfIndustryValue)}
                    self
                  />
                  <CompareBar
                    name={pcfIndustryYear ? `${pcfIndustryLabel} (${pcfIndustryYear})` : pcfIndustryLabel}
                    value={pcfIndustryValue}
                    max={Math.max(pcfValue, pcfIndustryValue)}
                  />
                </div>
              ) : null}
              {pcfDeltaPct !== null ? (
                <p className="pp-carbon-delta">
                  {pcfDeltaPct > 0 ? (
                    <>
                      <strong>{pcfDeltaPct}% lower</strong> than the {pcfIndustryLabel}
                    </>
                  ) : pcfDeltaPct < 0 ? (
                    <>
                      <strong className="pp-carbon-delta--above">{Math.abs(pcfDeltaPct)}% above</strong> the{' '}
                      {pcfIndustryLabel}
                    </>
                  ) : (
                    <>In line with the {pcfIndustryLabel}</>
                  )}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        {specs.length ? (
          <dl className="pp-specs">
            {specs.slice(0, 6).map((s) => (
              <div key={s.label} className="pp-spec">
                <dt className="pp-label">{s.label}</dt>
                <dd className={s.mono ? 'pp-spec-value pp-spec-value--mono' : 'pp-spec-value'} title={s.value}>
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </header>

      {/* ── Issued by ─────────────────────────────────────────────────────── */}
      <section className="pp-issued" aria-label="Issuer">
        <div className="pp-issued-main">
          <p className="pp-label">Issued by</p>
          <p className="pp-issued-name">
            <span>{legalName}</span>
            {producerCountry ? <span className="pp-issued-country">{countryName(producerCountry)}</span> : null}
          </p>
          <p className="pp-issued-meta">
            {[tradeNameProducer, issuedAt ? `Issued ${formatDate(issuedAt)}` : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {issuerDid ? <code className="pp-issued-did">{issuerDid}</code> : null}
        </div>
        <a className="pp-btn" href="#verify">
          <ShieldIcon size={15} />
          Verify integrity
        </a>
      </section>

      <p className="pp-visibility">
        <InfoIcon />
        <span>{AUDIENCE_NOTE[audience] ?? AUDIENCE_NOTE.public}</span>
      </p>

      {/* ── Categories ───────────────────────────────────────────────────── */}
      <div className="pp-categories" id="categories">
        <PassportTabs tabs={chapters} />

        <div className="pp-chapters">
          <Chapter
            id="identity"
            icon={<BoxIcon />}
            title="Identity"
            count={identityCount}
            preview={purityPercent !== null ? `${sentence(metal ?? '')} ${fmtPurity(purityPercent)}%`.trim() : gradeCode}
            open
          >
            {purpose || storyBullets.length ? (
              <div className="pp-intro">
                {purpose ? <p className="pp-lede">{purpose}</p> : null}
                {storyBullets.length ? (
                  <ul className="pp-bullets">
                    {storyBullets.map((b, i) => (
                      <li key={i}>
                        <CheckIcon />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <Group label="Product">
              <Fields rows={productRows} />
              {standardsList.length ? (
                <div className="pp-tags" aria-label="Applicable standards">
                  <span className="pp-tags-label">Standards</span>
                  {standardsList.map((s) => (
                    <span key={s} className="pp-tag">
                      {s}
                    </span>
                  ))}
                </div>
              ) : null}
            </Group>
            <Group label="Producer">
              <Fields rows={producerRows} />
            </Group>
          </Chapter>

          {originCount ? (
            <Chapter
              id="origin"
              icon={<RouteIcon />}
              title="Origin & trail"
              count={originCount}
              preview={madeAtName ? shortSiteName(madeAtName) : originCountry ? countryName(originCountry) : null}
            >
              <Fields rows={originRows} />
              {sites.length ? (
                <Group label="The trail">
                  <ol className="pp-trail">
                    {sites.map((site, i) => {
                      const sBpns = str(site.bpns)
                      const sCountry = str(site.country)
                      return (
                        <li key={`${sBpns ?? i}-${i}`} className="pp-trail-node">
                          <span className="pp-trail-dot" aria-hidden />
                          <div className="pp-trail-body">
                            <p className="pp-trail-kind">
                              {siteFunctionLabel(str(site.function))}
                              {sCountry ? ` · ${countryName(sCountry)}` : ''}
                            </p>
                            <p className="pp-trail-name">{str(site.name) ?? '—'}</p>
                            {sBpns ? <code className="pp-trail-code">{sBpns}</code> : null}
                          </div>
                        </li>
                      )
                    })}
                    <li className="pp-trail-node pp-trail-node--end">
                      <span className="pp-trail-dot" aria-hidden>
                        <CheckIcon />
                      </span>
                      <div className="pp-trail-body">
                        <p className="pp-trail-kind">
                          Passport issued{issuedAt ? ` · ${formatDate(issuedAt)}` : ''}
                        </p>
                        <p className="pp-trail-name">{legalName}</p>
                        {bpnl ? <code className="pp-trail-code">{bpnl}</code> : null}
                      </div>
                    </li>
                  </ol>
                  <p className="pp-note">
                    Each site carries a Catena-X CX-0010 Business Partner Number that resolves through the
                    issuer&rsquo;s DID document.
                  </p>
                </Group>
              ) : null}
            </Chapter>
          ) : null}

          {sustainCount ? (
            <Chapter
              id="sustainability"
              icon={<LeafIcon />}
              title="Sustainability"
              count={sustainCount}
              preview={pcfValue !== null ? `${fmt(pcfValue)} ${pcfUnit}` : null}
              open
            >
              {measureCount ? (
                <Group label="Six impact measures · EF 3.1">
                  <div className="pp-measures" role="table" aria-label="EF 3.1 impact categories">
                    <div className="pp-mrow pp-mrow--head" role="row">
                      <span role="columnheader">Measure</span>
                      <span role="columnheader">Value</span>
                      <span role="columnheader">Data quality</span>
                      <span role="columnheader">Primary data</span>
                      <span role="columnheader">Year</span>
                    </div>
                    {LCIA_ORDER.map((cat) => {
                      const c = asDict(sustainability[cat.key])
                      return (
                        <MeasureRow
                          key={cat.key}
                          short={cat.short}
                          title={cat.title}
                          blurb={cat.blurb}
                          value={num(c.value)}
                          unit={str(c.unit)}
                          dqr={num(asDict(c.dataQualityRating).overall)}
                          pds={num(c.primaryDataSharePercent)}
                          year={num(c.referenceYear)}
                        />
                      )
                    })}
                  </div>
                  <p className="pp-note">
                    Data quality follows the PEF data-quality rating: 1 is best, 5 is worst. Primary data is
                    the share of the result measured at HZL sites rather than taken from background databases.
                  </p>
                </Group>
              ) : null}

              {breakdownCount ? (
                <Group label="Where the carbon comes from">
                  <PcfBreakdown breakdown={pcfBreakdown} unit={pcfUnit} total={pcfValue} />
                </Group>
              ) : null}

              {filled(methodRows) ? (
                <Group label="Method">
                  <Fields rows={methodRows} />
                </Group>
              ) : null}

              {epdNumber ? (
                <div className="pp-epd">
                  <span className="pp-epd-icon" aria-hidden>
                    <FileIcon />
                  </span>
                  <div className="pp-epd-body">
                    <p className="pp-epd-title">Environmental Product Declaration</p>
                    <p className="pp-epd-id">
                      <code>{epdNumber}</code>
                    </p>
                    <p className="pp-epd-meta">
                      {[
                        epdProgramOperator,
                        epdValidUntil ? `Valid until ${formatDate(epdValidUntil)}` : null,
                        epdPcr,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {epdUrl ? (
                    <a className="pp-btn pp-btn--ghost pp-epd-link" href={epdUrl} target="_blank" rel="noopener noreferrer">
                      View EPD
                      <ExternalIcon />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </Chapter>
          ) : null}

          {materialCount ? (
            <Chapter
              id="material"
              icon={<FlaskIcon />}
              title="Material & handling"
              count={materialCount}
              preview={formLabel}
            >
              {compositionRows.length ? (
                <Group label="Chemistry">
                  <div className="pp-chem" role="table" aria-label="Chemical composition">
                    <div className="pp-chem-row pp-chem-row--head" role="row">
                      <span role="columnheader">Element</span>
                      <span role="columnheader">Role</span>
                      <span role="columnheader" className="num">Min %</span>
                      <span role="columnheader" className="num">Max %</span>
                      <span role="columnheader" className="num">Typical %</span>
                      <span role="columnheader">Method</span>
                    </div>
                    {compositionRows.map((row, i) => {
                      const min = num(row.guaranteedMinPercent)
                      const max = num(row.guaranteedMaxPercent)
                      const typical = num(row.typicalAssayPercent)
                      return (
                        <div key={`${str(row.element) ?? i}-${i}`} className="pp-chem-row" role="row">
                          <span role="cell" className="pp-chem-el">
                            <strong>{str(row.element) ?? '—'}</strong>
                            {str(row.casNumber) ? <code>CAS {str(row.casNumber)}</code> : null}
                          </span>
                          <span role="cell" className="pp-chem-role">
                            {str(row.role) ? sentence(str(row.role) ?? '') : '—'}
                          </span>
                          <span role="cell" className="num" data-k="Min">
                            {min !== null ? fmtAssay(min) : '—'}
                          </span>
                          <span role="cell" className="num" data-k="Max">
                            {max !== null ? fmtAssay(max) : '—'}
                          </span>
                          <span role="cell" className="num" data-k="Typical">
                            {typical !== null ? fmtAssay(typical) : '—'}
                          </span>
                          <span role="cell" className="pp-chem-method">
                            {str(row.method) ?? '—'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </Group>
              ) : null}

              {filled(physicalRows) ? (
                <Group label="How it ships">
                  <Fields rows={physicalRows} />
                </Group>
              ) : null}

              {filled(useRows) ? (
                <Group label="Use & safety">
                  <Fields rows={useRows} stacked />
                  {str(useAndLife.sdsUrl) ? (
                    <p className="pp-note">
                      <a href={str(useAndLife.sdsUrl) ?? '#'} target="_blank" rel="noopener noreferrer">
                        Safety data sheet
                        <ExternalIcon />
                      </a>
                    </p>
                  ) : null}
                </Group>
              ) : null}
            </Chapter>
          ) : null}

          {circCount ? (
            <Chapter
              id="circularity"
              icon={<CycleIcon />}
              title="Circularity"
              count={circCount}
              preview={recycledTotal !== null ? `${fmt(recycledTotal)}% recycled content` : null}
            >
              {recycledTotal !== null || filled(recycledRows) ? (
                <Group label="Recycled content">
                  <div className="pp-recycled">
                    {recycledTotal !== null ? (
                      <p className="pp-recycled-num">
                        {fmt(recycledTotal)}%
                        <span>recycled content</span>
                      </p>
                    ) : null}
                    <Fields rows={recycledRows} />
                  </div>
                </Group>
              ) : null}
              {filled(afterUseRows) ? (
                <Group label="After use">
                  <Fields rows={afterUseRows} stacked />
                </Group>
              ) : null}
              {filled(esprRows) ? (
                <Group label="Designed to last · ESPR Annex III">
                  <Fields rows={esprRows} stacked />
                </Group>
              ) : null}
            </Chapter>
          ) : null}

          {complianceCount ? (
            <Chapter
              id="compliance"
              icon={<ShieldIcon size={16} />}
              title="Compliance"
              count={complianceCount}
              preview={
                complianceScore !== null
                  ? `EU compliance score ${complianceScore}%`
                  : [
                      regulations.length ? `${regulations.length} regulations` : null,
                      certifications.length ? `${certifications.length} certifications` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
              }
            >
              {regulations.length ? (
                <Group label="Regulations">
                  <ComplianceList rows={regulations} />
                </Group>
              ) : null}
              {certifications.length ? (
                <Group label="Certifications">
                  <ComplianceList rows={certifications} />
                </Group>
              ) : null}
              {str(lmeBrand.brandName) ? (
                <p className="pp-note">
                  LME-registered brand <strong>{str(lmeBrand.brandName)}</strong>
                  {str(lmeBrand.url) ? (
                    <>
                      {' · '}
                      <a href={str(lmeBrand.url) ?? '#'} target="_blank" rel="noopener noreferrer">
                        LME approved brands
                        <ExternalIcon />
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
            </Chapter>
          ) : null}

          {documents.length ? (
            <Chapter
              id="documents"
              icon={<FileIcon />}
              title="Documents"
              count={documents.length}
              countNoun="document"
              preview={null}
            >
              <ul className="pp-docs">
                {documents.map((doc, i) => {
                  const title = str(doc.title) ?? str(doc.label) ?? str(doc.id) ?? 'Document'
                  const url = str(doc.url)
                  const sha = str(doc.sha256)
                  const inner = (
                    <>
                      <span className="pp-doc-type">{docTypeLabel(str(doc.type), str(doc.tag))}</span>
                      <span className="pp-doc-main">
                        <span className="pp-doc-title">{title}</span>
                        <span className="pp-doc-meta">
                          {str(doc.issuer) ? `Issued by ${str(doc.issuer)}` : 'Issued document'}
                          {sha ? (
                            <>
                              {' · '}
                              <code title={sha}>SHA-256 {sha.slice(0, 12)}…</code>
                            </>
                          ) : null}
                        </span>
                      </span>
                      {url ? (
                        <span className="pp-doc-open" aria-hidden>
                          <ExternalIcon />
                        </span>
                      ) : null}
                    </>
                  )
                  return (
                    <li key={`${str(doc.id) ?? title}-${i}`}>
                      {url ? (
                        <a className="pp-doc" href={url} target="_blank" rel="noopener noreferrer">
                          {inner}
                        </a>
                      ) : (
                        <div className="pp-doc">{inner}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Chapter>
          ) : null}
        </div>
      </div>

      {/* Buyer-tier impact calculator + share (client island). */}
      <MarketingBand body={dpp.dpp} resolverUrl={digitalLink} productName={titlePrimary} />

      {/* ── Verify integrity · every artefact shown once ─────────────────── */}
      <section className="pp-verify" id="verify" aria-labelledby="pp-verify-title">
        <header className="pp-verify-head">
          <span className="pp-verify-icon" aria-hidden>
            <ShieldIcon size={17} />
          </span>
          <div className="pp-verify-heading">
            <h2 id="pp-verify-title">Verify integrity</h2>
            <p>
              {sigAlg ? `${sigAlgLabel(sigAlg)} signature by ${legalName}` : `Issued by ${legalName}`} ·
              tamper-evident
            </p>
          </div>
          {didDocUrl ? (
            <a className="pp-btn pp-btn--ghost" href={didDocUrl} target="_blank" rel="noopener noreferrer">
              DID document
              <ExternalIcon />
            </a>
          ) : null}
        </header>

        <div className="pp-verify-body">
          {bodyHash ? <Proof label="Passport hash · SHA-256" value={bodyHash} /> : null}
          {sigValue ? <Proof label={`Signature · ${sigAlg ?? 'Ed25519'}`} value={sigValue} /> : null}
          {materialDid ? <Proof label="Material ID · did:web" value={materialDid} /> : null}

          <dl className="pp-verify-grid">
            {uuid && !materialDid ? (
              <div>
                <dt className="pp-label">Passport ID</dt>
                <dd className="pp-mono" title={uuid}>
                  {uuid}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="pp-label">Issued</dt>
              <dd>{issuedAt ? formatDate(issuedAt) : '—'}</dd>
            </div>
            <div>
              <dt className="pp-label">Valid until</dt>
              <dd>{expiresAt ? formatDate(expiresAt) : '—'}</dd>
            </div>
            {lciaValidUntil ? (
              <div>
                <dt className="pp-label">LCIA valid until</dt>
                <dd>{formatDate(lciaValidUntil)}</dd>
              </div>
            ) : null}
            {schemaVersion ? (
              <div>
                <dt className="pp-label">Schema</dt>
                <dd>Chem-X DPP v{schemaVersion}</dd>
              </div>
            ) : null}
            {languages.length ? (
              <div>
                <dt className="pp-label">Languages</dt>
                <dd>{languages.map((l) => LANGUAGE[l] ?? l).join(', ')}</dd>
              </div>
            ) : null}
          </dl>

          <p className="pp-verify-note">
            {dpp.isDemo
              ? 'This is a demonstration passport. Its signature is a placeholder; production passports are signed with Ed25519 by Hindustan Zinc Limited.'
              : 'Verify the signature against the public key published in the issuer’s did:web document. Any change to the passport body changes its SHA-256 hash.'}
          </p>
        </div>
      </section>
    </article>
  )
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function filled(rows: Row[]): number {
  return rows.filter(([, v]) => v !== null && v !== undefined && v !== '').length
}

const COUNTRY_NAME: Record<string, string> = {
  IN: 'India', AE: 'United Arab Emirates', DE: 'Germany', JP: 'Japan', KR: 'South Korea',
  TW: 'Taiwan', US: 'United States', GB: 'United Kingdom', CN: 'China', SG: 'Singapore',
  IT: 'Italy', FR: 'France', NL: 'Netherlands', ES: 'Spain', BR: 'Brazil',
}
function countryName(code: string): string {
  return COUNTRY_NAME[code] ?? code
}
const SUBDIVISION: Record<string, string> = {
  'IN-RJ': 'Rajasthan',
  'IN-UT': 'Uttarakhand',
  'IN-UK': 'Uttarakhand',
  'IN-TG': 'Telangana',
  'IN-MH': 'Maharashtra',
}
const LANGUAGE: Record<string, string> = {
  en: 'English', hi: 'Hindi', de: 'German', fr: 'French', ja: 'Japanese', ko: 'Korean',
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** 2026-12-16 → 16 Dec 2026. Server-rendered, locale-stable. */
function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${Number(m[3])} ${month} ${m[1]}` : iso
}

/** PEF data-quality rating bands (1 = excellent … 5 = poor). */
function dqrLabel(dqr: number): string {
  if (dqr <= 1.5) return 'Excellent'
  if (dqr <= 2.0) return 'Very good'
  if (dqr <= 3.0) return 'Good'
  if (dqr <= 4.0) return 'Fair'
  return 'Poor'
}

/** Trail order: mine → concentrator → smelter → refinery → casting → depot. */
function siteRank(site: Dict): number {
  const f = (str(site.function) ?? '').toLowerCase()
  if (f.includes('mine')) return 0
  if (f.includes('concentr') || f.includes('mill')) return 1
  if (f.includes('smelt')) return 2
  if (f.includes('refin')) return 3
  if (f.includes('cast')) return 4
  if (f.includes('depot') || f.includes('warehouse')) return 6
  return 5
}
const SITE_FUNCTION: Record<string, string> = {
  smelter_hydro: 'Smelter · hydrometallurgical',
  smelter_pyro: 'Smelter · pyrometallurgical',
  smelter: 'Smelter',
  refinery: 'Refinery',
  mine: 'Mine',
  mine_underground: 'Underground mine',
  mine_opencast: 'Open-cast mine',
  depot: 'Depot',
  casting: 'Casting',
}
function siteFunctionLabel(fn: string | null): string {
  if (!fn) return 'Site'
  return SITE_FUNCTION[fn] ?? sentence(fn)
}
/** "Chanderiya Lead-Zinc Smelter (CLZS)" → "Chanderiya Lead-Zinc Smelter". */
function shortSiteName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '')
}

function uuidFromUpi(upi: string | null): string | null {
  if (!upi) return null
  const last = upi.split('/').pop() ?? ''
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(last) ? last : null
}

/** did:web resolution per the W3C did:web method. Ports are meant to be
 *  percent-encoded (`localhost%3A3000`); a bare numeric segment after the host
 *  is treated as a port so dev DIDs still resolve to something sensible. */
function didWebDocumentUrl(did: string): string | null {
  if (!did.startsWith('did:web:')) return null
  const parts = did.slice('did:web:'.length).split('?')[0]?.split(':') ?? []
  let host = decodeURIComponent(parts.shift() ?? '')
  if (!host) return null
  if (parts[0] && /^\d+$/.test(parts[0])) host = `${host}:${parts.shift()}`
  const scheme = /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https'
  const path = parts.map(decodeURIComponent).join('/')
  return path ? `${scheme}://${host}/${path}/did.json` : `${scheme}://${host}/.well-known/did.json`
}

function sigAlgLabel(alg: string): string {
  return /ed25519/i.test(alg) ? 'Ed25519' : alg
}

const DOC_TYPE: Record<string, string> = {
  epd: 'EPD',
  certificate: 'Cert',
  test_report: 'Test',
  declaration: 'Decl',
  policy: 'Policy',
  msds: 'SDS',
  sds: 'SDS',
}
function docTypeLabel(type: string | null, tag: string | null): string {
  if (tag) return tag
  return (type && DOC_TYPE[type]) ?? 'Doc'
}

function buildPhysicalRows(physical: Dict): Row[] {
  const dim = asDict(physical.dimensions)
  const bdim = asDict(physical.bundleDimensions)
  const pkg = asDict(physical.packaging)
  const unitMass = num(physical.unitMassKg)
  const unitTol = num(physical.unitMassToleranceKg)
  const bundleMass = num(physical.bundleMassKg)
  const bundleTol = num(physical.bundleMassToleranceKg)
  const unitsPerBundle = num(physical.unitsPerBundle)

  const dimsStr = (d: Dict): string | null => {
    const l = num(d.lengthMm)
    const w = num(d.widthMm)
    const h = num(d.heightMm)
    const tol = str(d.tolerance)
    if (l === null && w === null && h === null) return null
    const base = `${l ?? '—'} × ${w ?? '—'} × ${h ?? '—'} mm`
    return tol ? `${base} (${tol})` : base
  }
  const mass = (m: number | null, tol: number | null): string | null =>
    m !== null ? `${fmt(m, 4)} kg${tol !== null ? ` ± ${fmt(tol, 4)}` : ''}` : null

  return [
    ['Unit mass', mass(unitMass, unitTol)],
    ['Unit dimensions', dimsStr(dim)],
    ['Bundle mass', mass(bundleMass, bundleTol)],
    ['Bundle dimensions', dimsStr(bdim)],
    ['Units per bundle', unitsPerBundle !== null ? String(unitsPerBundle) : null],
    ['Strapping', str(pkg.strapMaterial)],
    ['Palletised', pkg.palletised === true ? 'Yes' : pkg.palletised === false ? 'No' : null],
    ['Markings', str(pkg.markings)],
  ]
}

// ── Sub-components ──────────────────────────────────────────────────────────

function Chapter({
  id,
  icon,
  title,
  count,
  countNoun = 'field',
  preview,
  open,
  children,
}: {
  id: string
  icon: React.ReactNode
  title: string
  count: number
  countNoun?: string
  preview?: string | null
  open?: boolean
  children: React.ReactNode
}) {
  return (
    <details className="pp-ch" id={id} open={open}>
      <summary className="pp-ch-sum">
        <span className="pp-ch-icon" aria-hidden>
          {icon}
        </span>
        <span className="pp-ch-heading">
          <span className="pp-ch-title">{title}</span>
          <span className="pp-ch-count">
            {count} {countNoun}
            {count === 1 ? '' : 's'}
          </span>
        </span>
        {preview ? <span className="pp-ch-preview">{preview}</span> : null}
        <span className="pp-ch-chev" aria-hidden>
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <div className="pp-ch-body">{children}</div>
    </details>
  )
}

function Group({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="pp-group">
      {label ? <p className="pp-group-label">{label}</p> : null}
      {children}
    </div>
  )
}

function Fields({ rows, stacked }: { rows: Row[]; stacked?: boolean }) {
  const visible = rows.filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (visible.length === 0) return null
  return (
    <dl className={`pp-fields${stacked ? ' pp-fields--stacked' : ''}`}>
      {visible.map(([k, v, opts]) => (
        <div key={k} className="pp-field">
          <dt>{k}</dt>
          <dd className={opts?.mono ? 'pp-mono' : undefined}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function CompareBar({
  name,
  value,
  max,
  self,
}: {
  name: string
  value: number
  max: number
  self?: boolean
}) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0
  return (
    <div className={`pp-cmp${self ? ' pp-cmp--self' : ''}`}>
      <span className="pp-cmp-name">{name}</span>
      <span className="pp-cmp-val">{fmt(value)}</span>
      <span className="pp-cmp-track" aria-hidden>
        <span style={{ width: `${pct}%` }} />
      </span>
    </div>
  )
}

function MeasureRow({
  short,
  title,
  blurb,
  value,
  unit,
  dqr,
  pds,
  year,
}: {
  short: string
  title: string
  blurb: string
  value: number | null
  unit: string | null
  dqr: number | null
  pds: number | null
  year: number | null
}) {
  // DQR meter fills toward "excellent": 1 → full, 5 → empty.
  const quality = dqr !== null ? Math.max(0, Math.min(1, (5 - dqr) / 4)) : null
  return (
    <div className={`pp-mrow${value === null ? ' pp-mrow--empty' : ''}`} role="row">
      <span className="pp-m-cat" role="cell">
        <span className="pp-m-code">{short}</span>
        <span className="pp-m-names">
          <span className="pp-m-title">{title}</span>
          <span className="pp-m-blurb">{blurb}</span>
        </span>
      </span>
      <span className="pp-m-val" role="cell">
        <strong>{value !== null ? fmt(value) : '—'}</strong>
        {unit ? <span>{prettyUnit(unit)}</span> : null}
      </span>
      <span className="pp-m-dqr" role="cell">
        <span className="pp-m-k">Data quality</span>
        {dqr !== null && quality !== null ? (
          <span className="pp-m-dqr-v">
            <span className="pp-meter" aria-hidden>
              <span style={{ width: `${quality * 100}%` }} />
            </span>
            <span>
              {dqr.toFixed(1)} · {dqrLabel(dqr)}
            </span>
          </span>
        ) : (
          <span>—</span>
        )}
      </span>
      <span className="pp-m-pds" role="cell">
        <span className="pp-m-k">Primary data</span>
        <span>{pds !== null ? `${fmt(pds)}%` : '—'}</span>
      </span>
      <span className="pp-m-year" role="cell">
        <span className="pp-m-k">Year</span>
        <span>{year ?? '—'}</span>
      </span>
    </div>
  )
}

/** Stage swatches use the data-viz series tokens, then quieter neutrals. */
const STAGE_COLOURS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'color-mix(in srgb, var(--chart-2) 50%, var(--obsidian-0))',
  'color-mix(in srgb, var(--chart-3) 50%, var(--obsidian-0))',
  'color-mix(in srgb, var(--chart-1) 45%, var(--obsidian-0))',
]

function PcfBreakdown({
  breakdown,
  unit,
  total,
}: {
  breakdown: Dict
  unit: string
  total: number | null
}) {
  const labels: Record<string, string> = {
    miningKgCo2e: 'Mining',
    concentrationKgCo2e: 'Concentration',
    smeltingKgCo2e: 'Smelting',
    refiningKgCo2e: 'Refining',
    castingKgCo2e: 'Casting',
    electricityKgCo2e: 'Electricity',
    thermalEnergyKgCo2e: 'Thermal energy',
    transportInboundKgCo2e: 'Inbound transport',
  }
  const rows = Object.entries(breakdown)
    .map(([k, v]) => ({
      key: k,
      label: labels[k] ?? sentence(k.replace(/KgCo2e$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()),
      value: num(v),
    }))
    .filter((r): r is { key: string; label: string; value: number } => r.value !== null && r.value > 0)
    .sort((a, b) => b.value - a.value)
  if (rows.length === 0) return null
  const sum = rows.reduce((acc, r) => acc + r.value, 0)

  return (
    <div className="pp-pcf">
      <div className="pp-pcf-bar" role="img" aria-label="Share of carbon footprint by stage">
        {rows.map((r, i) => (
          <span
            key={r.key}
            style={{ width: `${(r.value / sum) * 100}%`, background: STAGE_COLOURS[i] ?? 'var(--fg-faint)' }}
            title={`${r.label} · ${fmt(r.value)} ${unit}`}
          />
        ))}
      </div>
      <ul className="pp-pcf-legend">
        {rows.map((r, i) => (
          <li key={r.key}>
            <span
              className="pp-pcf-swatch"
              style={{ background: STAGE_COLOURS[i] ?? 'var(--fg-faint)' }}
              aria-hidden
            />
            <span className="pp-pcf-name">{r.label}</span>
            <span className="pp-pcf-share">{Math.round((r.value / sum) * 100)}%</span>
            <span className="pp-pcf-val">{fmt(r.value)}</span>
          </li>
        ))}
      </ul>
      <p className="pp-note">
        Stage values in {unit}
        {total !== null ? (
          <>
            {' '}
            · passport total <strong>{fmt(total)}</strong>
          </>
        ) : null}
      </p>
    </div>
  )
}

function ComplianceList({ rows }: { rows: Dict[] }) {
  return (
    <ul className="pp-comp">
      {rows.map((r, i) => {
        const status = str(r.status)
        const valid = [str(r.validFrom), str(r.validUntil)]
          .filter((x): x is string => Boolean(x))
          .map(formatDate)
          .join(' → ')
        const ok = status === 'compliant' || status === 'valid' || status === 'active'
        return (
          <li key={`${str(r.name) ?? i}-${i}`} className="pp-comp-row">
            <div className="pp-comp-main">
              <p className="pp-comp-name">{str(r.name) ?? '—'}</p>
              <p className="pp-comp-meta">
                {[str(r.reference), str(r.issuer)].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
            <div className="pp-comp-side">
              {status ? (
                <span className={`pp-status${ok ? ' pp-status--ok' : ''}`}>
                  {ok ? <CheckIcon /> : null}
                  {sentence(status)}
                </span>
              ) : null}
              {valid ? <span className="pp-comp-valid">{valid}</span> : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Proof({ label, value }: { label: string; value: string }) {
  return (
    <div className="pp-proof">
      <div className="pp-proof-head">
        <span className="pp-label">{label}</span>
        <CopyButton value={value} label={label} />
      </div>
      <code className="pp-proof-value">{value}</code>
    </div>
  )
}

// ── Icons (Lucide geometry, inlined so the document stays dependency-free) ──

function Svg({ size = 16, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}
function CheckIcon() {
  return (
    <Svg size={13}>
      <path d="M20 6 9 17l-5-5" strokeWidth="2.2" />
    </Svg>
  )
}
function ShieldIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  )
}
function LockIcon() {
  return (
    <Svg size={13}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </Svg>
  )
}
function InfoIcon() {
  return (
    <Svg size={15}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </Svg>
  )
}
function BoxIcon() {
  return (
    <Svg>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12M3.3 7l7.7 4.73a2 2 0 0 0 2 0L20.7 7" />
    </Svg>
  )
}
function RouteIcon() {
  return (
    <Svg>
      <circle cx="6" cy="19" r="3" />
      <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
      <circle cx="18" cy="5" r="3" />
    </Svg>
  )
}
function LeafIcon() {
  return (
    <Svg>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </Svg>
  )
}
function FlaskIcon() {
  return (
    <Svg>
      <path d="M10 2v7.53a2 2 0 0 1-.21.9L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.07-10.12a2 2 0 0 1-.21-.9V2" />
      <path d="M8.5 2h7M7 16h10" />
    </Svg>
  )
}
function CycleIcon() {
  return (
    <Svg>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </Svg>
  )
}
function FileIcon() {
  return (
    <Svg>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8" />
    </Svg>
  )
}
function ExternalIcon() {
  return (
    <Svg size={13}>
      <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </Svg>
  )
}

/** Stacked-ingot illustration for passports without a product photo, drawn as
 *  metal on obsidian. Faces are shaded from the zinc illustration token via
 *  CSS classes (see .pp-ingot-* below); lead reads darker than zinc. */
function IngotArt({ metal, label }: { metal: string | null; label: string }) {
  const m = (metal ?? 'zinc').toLowerCase()
  const layers = [
    { ox: 62, oy: 170 },
    { ox: 70, oy: 134 },
    { ox: 58, oy: 98 },
  ]
  return (
    <svg
      viewBox="16 27 288 216"
      className={`pp-ingot pp-ingot--${m === 'lead' ? 'lead' : m === 'silver' ? 'silver' : 'zinc'}`}
      role="img"
      aria-label={`${sentence(m)} ingots`}
    >
      <defs>
        <linearGradient id="pp-ingot-sheen" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="46%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="62%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pp-ingot-floor" cx="50%" cy="50%" r="50%">
          <stop offset="0%" style={{ stopColor: 'var(--obsidian-0)', stopOpacity: 0.95 }} />
          <stop offset="100%" style={{ stopColor: 'var(--obsidian-0)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <ellipse cx="166" cy="212" rx="130" ry="16" fill="url(#pp-ingot-floor)" />
      {layers.map((l, i) => (
        <g key={i}>
          <path
            className="pp-ingot-top"
            d={`M${l.ox + 50},${l.oy - 26} L${l.ox + 190},${l.oy - 26} L${l.ox + 150},${l.oy} L${l.ox + 10},${l.oy} Z`}
          />
          <path
            className="pp-ingot-side"
            d={`M${l.ox + 150},${l.oy} L${l.ox + 190},${l.oy - 26} L${l.ox + 200},${l.oy + 8} L${l.ox + 160},${l.oy + 34} Z`}
          />
          <path
            className="pp-ingot-front"
            d={`M${l.ox + 10},${l.oy} L${l.ox + 150},${l.oy} L${l.ox + 160},${l.oy + 34} L${l.ox},${l.oy + 34} Z`}
          />
          <path
            className="pp-ingot-shine"
            d={`M${l.ox + 10},${l.oy} L${l.ox + 150},${l.oy} L${l.ox + 160},${l.oy + 34} L${l.ox},${l.oy + 34} Z`}
            fill="url(#pp-ingot-sheen)"
          />
          <path className="pp-ingot-edge" d={`M${l.ox + 10},${l.oy + 0.5} L${l.ox + 150},${l.oy + 0.5}`} />
        </g>
      ))}
      <text className="pp-ingot-label" x={58 + 80} y={98 + 22} textAnchor="middle">
        {label.toUpperCase()}
      </text>
    </svg>
  )
}

// ── Styles ──────────────────────────────────────────────────────────────────
// Every colour, radius and font is a c6trail-obsidian token from
// @dpp/ui/tokens.css. Mono is reserved for identifiers; numbers are tabular.

function DocStyle() {
  return <style>{DOC_CSS}</style>
}

const DOC_CSS = `
.pp {
  font-family: var(--font-body);
  color: var(--fg-default);
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 24px 24px;
  font-size: var(--text-base);
  line-height: 1.6;
}
.pp *, .pp *::before, .pp *::after { box-sizing: border-box; }
.pp p { margin: 0; }
.pp code, .pp .pp-mono {
  font-family: var(--font-mono);
  font-size: 0.9em;
  letter-spacing: 0;
}
.pp a { color: var(--fg-link); text-decoration: none; text-underline-offset: 3px; }
.pp a:hover { text-decoration: underline; }
.pp a svg { display: inline-block; vertical-align: -2px; margin-left: 4px; }
.pp :focus-visible { outline: none; box-shadow: var(--shadow-focus); border-radius: var(--radius-sm); }

.pp-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--fg-subtle);
  line-height: 1.4;
}
.pp-note { margin-top: 14px; font-size: var(--text-sm); color: var(--fg-subtle); line-height: 1.6; }
.pp-note strong { color: var(--fg-muted); font-weight: 600; }

/* Buttons */
.pp-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 40px; padding: 0 16px;
  border-radius: 10px;
  background: var(--color-accent);
  color: var(--fg-on-accent) !important;
  font-size: 13.5px; font-weight: 600; white-space: nowrap;
  border: 1px solid transparent;
  transition: background var(--motion-fast) var(--ease-standard), border-color var(--motion-fast) var(--ease-standard);
}
.pp-btn:hover { background: var(--color-accent-hover); text-decoration: none !important; }
.pp-btn svg { margin: 0 !important; vertical-align: 0 !important; }
.pp-btn--ghost {
  background: transparent;
  color: var(--fg-default) !important;
  border-color: var(--surface-border-strong);
}
.pp-btn--ghost:hover { background: var(--surface-hover); }

/* ── Hero ─────────────────────────────────────────────────── */
.pp-hero { padding-top: 40px; }
.pp-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
.pp-chip {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 11px;
  border-radius: var(--radius-pill);
  font-size: 12.5px; font-weight: 600;
  border: 1px solid transparent;
}
.pp-chip--ok {
  background: var(--status-success-bg);
  color: var(--status-success-fg);
  border-color: color-mix(in srgb, var(--status-success-fg) 28%, transparent);
}
.pp-chip--plain { background: var(--status-neutral-bg); color: var(--status-neutral-fg); border-color: var(--surface-border); }
.pp-chip--warn { background: var(--status-warn-bg); color: var(--status-warn-fg); }
.pp-chip-quiet {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12.5px; font-weight: 500; color: var(--fg-subtle);
}

.pp-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  grid-template-areas: "head plate" "carbon plate";
  grid-template-rows: auto 1fr;
  column-gap: 56px;
  margin-top: 22px;
}
.pp-hero-grid--nocarbon { grid-template-areas: "head plate" "head plate"; }
.pp-hero-head { grid-area: head; }
.pp-plate { grid-area: plate; }
.pp-carbon { grid-area: carbon; }

.pp-title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: clamp(38px, 6.2vw, 64px);
  line-height: 1.02;
  letter-spacing: -0.028em;
  color: var(--fg-headline);
  text-wrap: balance;
}
.pp-subtitle {
  margin-top: 14px !important;
  font-size: 17px;
  line-height: 1.5;
  color: var(--fg-muted);
  max-width: 44ch;
  text-wrap: pretty;
}
.pp-story { margin-top: 6px !important; font-size: 15px; color: var(--fg-subtle); }

/* Product visual — photo or ingot art on an obsidian plate */
.pp-plate {
  margin: 0;
  align-self: start;
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-xl);
  overflow: hidden;
  background: var(--surface-trail);
  border: 1px solid var(--surface-border);
  box-shadow: var(--elev-4);
}
.pp-plate img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pp-ingot { display: block; width: 100%; height: 100%; color: var(--fg-default); }
.pp-ingot--zinc  { --ingot: var(--color-zinc); }
.pp-ingot--lead  { --ingot: color-mix(in srgb, var(--color-zinc) 62%, var(--obsidian-0)); }
.pp-ingot--silver { --ingot: color-mix(in srgb, var(--color-zinc) 55%, var(--fg-default)); }
.pp-ingot-top   { fill: color-mix(in srgb, var(--ingot) 78%, var(--fg-default)); }
.pp-ingot-front { fill: var(--ingot); }
.pp-ingot-side  { fill: color-mix(in srgb, var(--ingot) 58%, var(--obsidian-0)); }
.pp-ingot-edge  { stroke: color-mix(in srgb, var(--ingot) 40%, var(--fg-default)); stroke-width: 1; }
.pp-ingot-label {
  font-family: var(--font-body);
  font-size: 9px; font-weight: 700; letter-spacing: 1.4px;
  fill: var(--obsidian-1); fill-opacity: 0.7;
}

/* Carbon headline */
.pp-carbon {
  margin-top: 28px;
  padding: 20px 22px;
  border-radius: var(--radius-lg);
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  align-self: start;
}
.pp-carbon-top { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.pp-carbon-method { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-carbon-value { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; margin-top: 8px !important; }
.pp-carbon-num {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(40px, 5vw, 52px);
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--fg-headline);
  font-variant-numeric: tabular-nums;
}
.pp-carbon-unit { font-size: var(--text-base); color: var(--fg-muted); }
.pp-compare { display: grid; gap: 12px; margin-top: 18px; }
.pp-cmp {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px;
  font-size: var(--text-sm); color: var(--fg-subtle);
}
.pp-cmp-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-cmp-val { font-variant-numeric: tabular-nums; color: var(--fg-muted); font-weight: 500; }
.pp-cmp-track {
  grid-column: 1 / -1;
  height: 6px; border-radius: var(--radius-pill);
  background: var(--obsidian-3); overflow: hidden;
}
.pp-cmp-track > span { display: block; height: 100%; border-radius: inherit; background: var(--fg-faint); }
.pp-cmp--self .pp-cmp-name { color: var(--fg-default); font-weight: 600; }
.pp-cmp--self .pp-cmp-val { color: var(--fg-default); font-weight: 600; }
.pp-cmp--self .pp-cmp-track > span { background: var(--color-accent); }
.pp-carbon-delta {
  margin-top: 16px !important; padding-top: 14px;
  border-top: 1px solid var(--surface-divider);
  font-size: var(--text-sm); color: var(--fg-muted);
}
.pp-carbon-delta strong { color: var(--status-success-fg); font-weight: 600; }
.pp-carbon-delta strong.pp-carbon-delta--above { color: var(--status-warn-fg); }

/* Spec strip */
.pp-specs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 24px 24px;
  margin: 40px 0 0;
  padding-top: 28px;
  border-top: 1px solid var(--surface-border);
}
.pp-spec { min-width: 0; margin: 0; }
.pp-spec dt { margin: 0; }
.pp-spec-value {
  margin: 8px 0 0;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 17px;
  line-height: 1.3;
  color: var(--fg-default);
  font-variant-numeric: tabular-nums;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.pp-spec-value--mono {
  font-family: var(--font-mono); font-size: 13.5px; font-weight: 500;
  overflow-wrap: anywhere; padding-top: 3px;
}

/* ── Issued by ────────────────────────────────────────────── */
.pp-issued {
  display: flex; align-items: center; justify-content: space-between; gap: 20px;
  margin-top: 32px;
  padding: 20px 22px;
  border-radius: 14px;
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
}
.pp-issued-main { min-width: 0; }
.pp-issued-name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin-top: 6px !important; }
.pp-issued-name > span:first-child {
  font-family: var(--font-display); font-weight: 600; font-size: 18px; color: var(--fg-headline);
}
.pp-issued-country { font-size: var(--text-sm); color: var(--fg-muted); }
.pp-issued-meta { margin-top: 2px !important; font-size: var(--text-sm); color: var(--fg-subtle); }
.pp-issued-did {
  display: block; margin-top: 10px;
  font-size: 12px !important; color: var(--fg-subtle);
  word-break: break-all;
}

.pp-visibility {
  display: flex; gap: 10px; align-items: flex-start;
  margin-top: 18px !important;
  font-size: var(--text-sm); line-height: 1.6; color: var(--fg-subtle);
  max-width: 82ch;
}
.pp-visibility svg { flex-shrink: 0; margin-top: 2px; }

/* ── Tabs ─────────────────────────────────────────────────── */
.pp-categories { margin-top: 40px; scroll-margin-top: 80px; }
.pp-tabs {
  display: flex; gap: 4px; overflow-x: auto;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--surface-border);
  scrollbar-width: none;
}
.pp-tabs::-webkit-scrollbar { display: none; }
.pp-tab {
  flex-shrink: 0;
  display: inline-flex; align-items: center;
  height: 34px; padding: 0 12px;
  border-radius: var(--radius-md);
  font-size: var(--text-sm); font-weight: 600;
  color: var(--fg-subtle) !important;
  transition: color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.pp-tab:hover { color: var(--fg-default) !important; background: var(--surface-hover); text-decoration: none !important; }
.pp-tab[aria-current='true'] { color: var(--fg-default) !important; background: var(--obsidian-3); }

/* ── Chapters ─────────────────────────────────────────────── */
.pp-ch { border-bottom: 1px solid var(--surface-border); scroll-margin-top: 80px; }
.pp-ch-sum {
  display: flex; align-items: center; gap: 14px;
  padding: 18px 4px;
  cursor: pointer; list-style: none;
  border-radius: var(--radius-md);
  transition: background var(--motion-fast) var(--ease-standard);
}
.pp-ch-sum::-webkit-details-marker { display: none; }
.pp-ch-sum:hover { background: color-mix(in srgb, var(--surface-card) 60%, transparent); }
.pp-ch-icon {
  display: grid; place-items: center; flex-shrink: 0;
  width: 34px; height: 34px; border-radius: 9px;
  background: var(--obsidian-2); color: var(--fg-muted);
  border: 1px solid var(--surface-divider);
}
.pp-ch-heading { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.pp-ch-title { font-family: var(--font-display); font-weight: 600; font-size: 16.5px; color: var(--fg-headline); line-height: 1.3; }
.pp-ch-count { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-ch-preview {
  font-size: var(--text-sm); color: var(--fg-muted); font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 40%;
}
.pp-ch-chev { color: var(--fg-subtle); display: grid; transition: transform var(--motion-base) var(--ease-standard); }
.pp-ch[open] > .pp-ch-sum .pp-ch-chev { transform: rotate(180deg); }
.pp-ch-body { padding: 4px 0 32px; }

.pp-group { margin-top: 26px; }
.pp-group:first-child { margin-top: 6px; }
.pp-group-label {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
  color: var(--fg-subtle);
  margin-bottom: 6px !important;
}

.pp-intro { margin: 4px 0 8px; max-width: 72ch; }
.pp-lede { font-size: 15px; line-height: 1.65; color: var(--fg-muted); }
.pp-bullets { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 8px; }
.pp-bullets li { display: flex; gap: 10px; font-size: var(--text-base); color: var(--fg-muted); line-height: 1.55; }
.pp-bullets svg { flex-shrink: 0; margin-top: 4px; color: var(--status-success-fg); }

/* Label / value rows — two columns of pairs, hairline separated */
.pp-fields {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 40px; margin: 0;
}
.pp-field {
  display: flex; justify-content: space-between; align-items: baseline; gap: 20px;
  padding: 12px 0;
  border-top: 1px solid var(--surface-divider);
  min-width: 0;
}
.pp-field dt { flex-shrink: 0; max-width: 48%; font-size: var(--text-sm); color: var(--fg-subtle); }
.pp-field dd {
  margin: 0; min-width: 0; text-align: right;
  font-size: var(--text-sm); font-weight: 500; color: var(--fg-default);
  font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.pp-field dd.pp-mono { font-weight: 400; font-size: 12.5px; }
.pp-idval { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 1px; }
.pp-idval code { font-size: 12.5px; color: var(--fg-default); }
.pp-idval small { font-size: var(--text-xs); font-weight: 400; color: var(--fg-subtle); }
.pp-fields--stacked .pp-field { flex-direction: column; justify-content: flex-start; align-items: stretch; gap: 4px; }
.pp-fields--stacked dt { max-width: none; }
.pp-fields--stacked dd { text-align: left; font-weight: 400; color: var(--fg-default); line-height: 1.6; }

.pp-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-top: 12px; border-top: 1px solid var(--surface-divider); }
.pp-tags-label { font-size: var(--text-sm); color: var(--fg-subtle); margin-right: 8px; }
.pp-tag {
  display: inline-flex; align-items: center; height: 24px; padding: 0 9px;
  border-radius: var(--radius-pill); border: 1px solid var(--surface-border);
  background: var(--obsidian-2); font-size: var(--text-xs); font-weight: 500; color: var(--fg-muted);
}

/* Trail */
.pp-trail { list-style: none; margin: 8px 0 18px; padding: 0; position: relative; }
.pp-trail-node { position: relative; display: flex; gap: 16px; padding: 0 0 22px; }
.pp-trail-node:last-child { padding-bottom: 0; }
.pp-trail-node::before {
  content: ''; position: absolute; left: 9px; top: 22px; bottom: 0; width: 2px;
  background: color-mix(in srgb, var(--color-trail-amber) 35%, transparent);
}
.pp-trail-node:last-child::before { display: none; }
.pp-trail-dot {
  flex-shrink: 0; position: relative; z-index: 1; margin-top: 3px;
  width: 20px; height: 20px; border-radius: var(--radius-pill);
  background: var(--color-trail-amber-soft);
  border: 2px solid var(--color-trail-amber);
  display: grid; place-items: center;
}
.pp-trail-node--end .pp-trail-dot {
  background: var(--color-accent); border-color: var(--color-accent); color: var(--fg-on-accent);
}
.pp-trail-body { min-width: 0; }
.pp-trail-kind { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-trail-name { margin-top: 2px !important; font-size: 15px; font-weight: 600; color: var(--fg-default); }
.pp-trail-code { display: inline-block; margin-top: 4px; font-size: 12px !important; color: var(--fg-subtle); }

/* Six measures */
.pp-measures { display: grid; }
.pp-mrow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 170px 96px 52px;
  gap: 16px; align-items: center;
  padding: 14px 0;
  border-top: 1px solid var(--surface-divider);
}
.pp-mrow--head { padding: 6px 0 8px; border-top: 0; }
.pp-mrow--head span {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--fg-subtle);
}
.pp-mrow--head span:nth-child(n+2) { text-align: right; }
.pp-mrow--head span:nth-child(3) { text-align: left; }
.pp-m-cat { display: flex; align-items: center; gap: 12px; min-width: 0; }
.pp-m-code {
  flex-shrink: 0; min-width: 44px; height: 24px; padding: 0 6px;
  display: grid; place-items: center;
  border-radius: var(--radius-sm); background: var(--obsidian-2); border: 1px solid var(--surface-divider);
  font-size: 10.5px; font-weight: 700; letter-spacing: 0.04em; color: var(--fg-muted);
}
.pp-m-names { display: flex; flex-direction: column; min-width: 0; }
.pp-m-title { font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.pp-m-blurb { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-m-val { text-align: right; font-variant-numeric: tabular-nums; }
.pp-m-val strong { font-family: var(--font-display); font-weight: 600; font-size: 17px; color: var(--fg-headline); }
.pp-m-val span { display: block; font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-m-dqr-v { display: inline-flex; align-items: center; gap: 10px; font-size: var(--text-sm); color: var(--fg-muted); white-space: nowrap; }
.pp-meter { width: 44px; height: 5px; border-radius: var(--radius-pill); background: var(--obsidian-3); overflow: hidden; flex-shrink: 0; }
.pp-meter > span { display: block; height: 100%; background: var(--color-accent); border-radius: inherit; }
.pp-m-pds, .pp-m-year { text-align: right; font-size: var(--text-sm); color: var(--fg-muted); font-variant-numeric: tabular-nums; }
.pp-m-k { display: none; }
.pp-mrow--empty .pp-m-title { color: var(--fg-subtle); }

/* PCF breakdown */
.pp-pcf-bar { display: flex; height: 12px; border-radius: var(--radius-pill); overflow: hidden; gap: 2px; margin-top: 8px; }
.pp-pcf-bar span { display: block; height: 100%; }
.pp-pcf-legend {
  list-style: none; margin: 16px 0 0; padding: 0;
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 40px;
}
.pp-pcf-legend li {
  display: grid; grid-template-columns: 10px minmax(0, 1fr) 44px 64px; gap: 12px; align-items: center;
  padding: 9px 0; border-top: 1px solid var(--surface-divider);
  font-size: var(--text-sm); font-variant-numeric: tabular-nums;
}
.pp-pcf-swatch { width: 10px; height: 10px; border-radius: 3px; }
.pp-pcf-name { color: var(--fg-default); }
.pp-pcf-share { text-align: right; color: var(--fg-subtle); }
.pp-pcf-val { text-align: right; color: var(--fg-default); font-weight: 500; }

/* EPD */
.pp-epd {
  display: flex; align-items: center; gap: 16px;
  margin-top: 26px; padding: 18px 20px;
  border-radius: var(--radius-lg);
  background: var(--surface-card); border: 1px solid var(--surface-border);
}
.pp-epd-icon {
  display: grid; place-items: center; flex-shrink: 0;
  width: 40px; height: 40px; border-radius: 10px;
  background: var(--color-accent-soft); color: var(--color-accent);
}
.pp-epd-body { min-width: 0; flex: 1; }
.pp-epd-title { font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.pp-epd-id code { font-size: 12.5px; color: var(--fg-muted); }
.pp-epd-meta { margin-top: 2px !important; font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-epd-link { height: 36px; }
.pp-epd-link svg { margin-left: 0 !important; }

/* Chemistry */
.pp-chem { display: grid; }
.pp-chem-row {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 84px 84px 84px minmax(0, 1.2fr);
  gap: 14px; align-items: baseline;
  padding: 11px 0; border-top: 1px solid var(--surface-divider);
  font-size: var(--text-sm); color: var(--fg-muted);
}
.pp-chem-row--head { border-top: 0; padding: 6px 0 8px; }
.pp-chem-row--head span {
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--fg-subtle);
}
.pp-chem-row .num { text-align: right; font-variant-numeric: tabular-nums; color: var(--fg-default); }
.pp-chem-el { display: flex; flex-direction: column; min-width: 0; }
.pp-chem-el strong { color: var(--fg-default); font-weight: 600; }
.pp-chem-el code { font-size: 11.5px !important; color: var(--fg-subtle); }
.pp-chem-method { color: var(--fg-subtle); font-size: var(--text-xs); }

/* Recycled */
.pp-recycled { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 8px 32px; align-items: start; }
.pp-recycled-num {
  font-family: var(--font-display); font-weight: 600; font-size: 44px; line-height: 1;
  letter-spacing: -0.02em; color: var(--fg-headline); font-variant-numeric: tabular-nums;
  padding-top: 12px;
}
.pp-recycled-num span { display: block; margin-top: 6px; font-family: var(--font-body); font-size: var(--text-sm); font-weight: 500; letter-spacing: 0; color: var(--fg-subtle); }
.pp-recycled .pp-fields { grid-template-columns: minmax(0, 1fr); }

/* Compliance */
.pp-comp { list-style: none; margin: 0; padding: 0; }
.pp-comp-row {
  display: flex; justify-content: space-between; align-items: center; gap: 16px;
  padding: 13px 0; border-top: 1px solid var(--surface-divider);
}
.pp-comp-main { min-width: 0; }
.pp-comp-name { font-size: var(--text-base); font-weight: 600; color: var(--fg-default); }
.pp-comp-meta { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-comp-side { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.pp-status {
  display: inline-flex; align-items: center; gap: 5px;
  height: 24px; padding: 0 9px; border-radius: var(--radius-pill);
  font-size: var(--text-xs); font-weight: 600;
  background: var(--status-neutral-bg); color: var(--status-neutral-fg);
}
.pp-status--ok { background: var(--status-success-bg); color: var(--status-success-fg); }
.pp-comp-valid { font-size: var(--text-xs); color: var(--fg-subtle); font-variant-numeric: tabular-nums; }

/* Documents */
.pp-docs { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 40px; }
.pp-doc {
  display: flex; align-items: center; gap: 14px;
  padding: 13px 4px; border-top: 1px solid var(--surface-divider);
  color: var(--fg-default) !important; text-decoration: none !important;
  border-radius: 2px;
  transition: background var(--motion-fast) var(--ease-standard);
}
a.pp-doc:hover { background: color-mix(in srgb, var(--surface-card) 70%, transparent); }
.pp-doc-type {
  flex-shrink: 0; min-width: 48px; height: 26px; padding: 0 6px;
  display: grid; place-items: center;
  border-radius: var(--radius-sm); background: var(--obsidian-2); border: 1px solid var(--surface-divider);
  font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--fg-muted);
}
.pp-doc-main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.pp-doc-title { font-size: var(--text-sm); font-weight: 600; line-height: 1.4; }
.pp-doc-meta { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-doc-meta code { font-size: 11px !important; }
.pp-doc-open { color: var(--fg-subtle); flex-shrink: 0; }
.pp-doc-open svg { margin: 0 !important; }

/* ── Verify integrity ─────────────────────────────────────── */
.pp-verify {
  margin-top: 48px;
  border-radius: var(--radius-xl);
  background: var(--surface-card);
  border: 1px solid var(--surface-border);
  overflow: hidden;
  scroll-margin-top: 80px;
}
.pp-verify-head {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 18px 24px; border-bottom: 1px solid var(--surface-border);
}
.pp-verify-icon {
  display: grid; place-items: center; flex-shrink: 0;
  width: 36px; height: 36px; border-radius: 10px;
  background: var(--status-success-bg); color: var(--status-success-fg);
}
.pp-verify-heading { flex: 1; min-width: 180px; }
.pp-verify-heading h2 { margin: 0; font-family: var(--font-display); font-weight: 600; font-size: 17px; color: var(--fg-headline); }
.pp-verify-heading p { font-size: var(--text-xs); color: var(--fg-subtle); }
.pp-verify-head .pp-btn { height: 36px; }
.pp-verify-head .pp-btn svg { margin-left: 0 !important; }
.pp-verify-body { padding: 8px 24px 22px; }
.pp-proof { padding: 14px 0; border-bottom: 1px solid var(--surface-divider); }
.pp-proof-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 6px; }
.pp-proof-value {
  display: block; font-size: 12px !important; line-height: 1.65;
  color: var(--fg-muted); word-break: break-all;
}
.pp-copy {
  display: inline-flex; align-items: center; gap: 5px;
  height: 26px; padding: 0 8px; border-radius: var(--radius-sm);
  border: 0; background: transparent; cursor: pointer;
  font: inherit; font-size: var(--text-xs); font-weight: 600; color: var(--fg-subtle);
  transition: color var(--motion-fast) var(--ease-standard), background var(--motion-fast) var(--ease-standard);
}
.pp-copy:hover { color: var(--fg-default); background: var(--surface-hover); }
.pp-verify-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 20px 20px;
  margin: 18px 0 0;
}
.pp-verify-grid > div { min-width: 0; }
.pp-verify-grid dd {
  margin: 6px 0 0; font-size: var(--text-sm); font-weight: 600; color: var(--fg-default);
  font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pp-verify-grid dd.pp-mono { font-weight: 400; font-size: 12px; }
.pp-verify-note { margin-top: 18px !important; font-size: var(--text-xs); line-height: 1.6; color: var(--fg-subtle); max-width: 90ch; }

/* ── Responsive ───────────────────────────────────────────── */
@media (max-width: 1000px) {
  .pp-specs { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .pp-mrow { grid-template-columns: minmax(0, 1fr) 150px 150px 80px 44px; gap: 12px; }
}
@media (max-width: 860px) {
  .pp-hero-grid, .pp-hero-grid--nocarbon {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "head" "plate" "carbon";
    grid-template-rows: auto;
  }
  .pp-plate { margin-top: 24px; aspect-ratio: 16 / 10; }
  .pp-carbon { margin-top: 16px; }
  .pp-fields, .pp-pcf-legend, .pp-docs { grid-template-columns: minmax(0, 1fr); }
  .pp-chem-row { grid-template-columns: minmax(0, 1fr) 72px 72px 72px; }
  .pp-chem-row .pp-chem-role, .pp-chem-row .pp-chem-method { display: none; }
}
@media (max-width: 640px) {
  .pp { padding: 0 18px 16px; }
  .pp-hero { padding-top: 24px; }
  .pp-subtitle { font-size: 15.5px; }
  .pp-specs { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; margin-top: 32px; padding-top: 24px; }
  .pp-issued { flex-direction: column; align-items: stretch; padding: 18px; }
  .pp-issued .pp-btn { width: 100%; }
  .pp-ch-preview { display: none; }
  .pp-ch-sum { padding: 16px 0; }
  .pp-field { flex-direction: column; align-items: stretch; gap: 2px; padding: 11px 0; }
  .pp-field dt { max-width: none; font-size: var(--text-xs); }
  .pp-field dd { text-align: left; font-size: var(--text-base); }
  .pp-idval { align-items: flex-start; }
  .pp-mrow--head { display: none; }
  .pp-mrow {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-areas: "cat cat val" "dqr dqr pds";
    gap: 10px 12px; padding: 14px 0;
  }
  .pp-m-cat { grid-area: cat; align-items: flex-start; }
  .pp-m-code { display: none; }
  .pp-m-val { grid-area: val; }
  .pp-m-dqr { grid-area: dqr; }
  .pp-m-pds { grid-area: pds; }
  .pp-m-year { display: none; }
  .pp-m-k { display: block; font-size: 10.5px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--fg-subtle); margin-bottom: 3px; }
  .pp-m-dqr, .pp-m-pds { text-align: left; }
  .pp-pcf-legend li { grid-template-columns: 10px minmax(0, 1fr) 40px 56px; }
  .pp-recycled { grid-template-columns: minmax(0, 1fr); }
  .pp-epd { flex-wrap: wrap; }
  .pp-epd-link { width: 100%; }
  .pp-comp-row { flex-direction: column; align-items: flex-start; gap: 8px; }
  .pp-comp-side { flex-direction: row; align-items: center; gap: 10px; }
  .pp-verify-head { padding: 16px 18px; }
  .pp-verify-head .pp-btn { width: 100%; }
  .pp-verify-body { padding: 4px 18px 18px; }
  .pp-verify-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`
