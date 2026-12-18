'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Circle,
  CircleAlert,
  CircleDashed,
  CircleDot,
  CircleHelp,
  Database,
  FileCheck,
  FlaskConical,
  Layers,
  Library,
  Loader2,
  Lock,
  Package,
  Plug,
  Sparkles,
  Truck,
  UserPlus,
  Workflow,
} from 'lucide-react'

import type {
  DataSource,
  ManifestStep,
  ProcessStep,
  ProductChainStep,
  ProductDetail,
  ProductManifest,
  ProductSummary,
} from '@/lib/product-api'

import { createDraftAction } from '../actions'

export interface ProductBundle {
  product: ProductSummary
  detail: ProductDetail | null
  manifest: ProductManifest | null
  fullManifest?: ProductManifest | null
  availableVersions: string[]
}

interface Props {
  bundles: ProductBundle[]
  canonicalChain: ProcessStep[]
}

const ALL_DPP_VERSIONS: {
  id: string
  label: string
  tagline: string
  status: 'available' | 'planned'
}[] = [
  {
    id: '1.0',
    label: 'DPP 1.0',
    tagline: 'Trust-building manifest · 106 attributes',
    status: 'available',
  },
  { id: '1.5', label: 'DPP 1.5', tagline: 'MES telemetry + supplier sourcing', status: 'planned' },
  {
    id: '2',
    label: 'DPP 2.0',
    tagline: 'CBAM Registry + EU Battery Regulation hooks',
    status: 'planned',
  },
  {
    id: '3',
    label: 'DPP 3.0',
    tagline: 'Recycled-content mass-balance + end-of-life routing',
    status: 'planned',
  },
  {
    id: '4',
    label: 'DPP 4.0',
    tagline: 'Full PEF (16 categories) + biodiversity + tailings',
    status: 'planned',
  },
]

type StepId = 'product' | 'process' | 'version' | 'parameters' | 'cast'

const STEPS: { id: StepId; label: string; subtitle: string; icon: typeof Sparkles }[] = [
  { id: 'product', label: 'Product', subtitle: 'Pick the HZL product', icon: Sparkles },
  { id: 'process', label: 'Process', subtitle: 'Confirm the production chain', icon: Workflow },
  { id: 'version', label: 'DPP version', subtitle: 'Choose schema version', icon: Layers },
  {
    id: 'parameters',
    label: 'Parameters',
    subtitle: 'Review locked attribute roster',
    icon: FileCheck,
  },
  { id: 'cast', label: 'Cast', subtitle: 'Identify this passport', icon: Package },
]

export function NewPassportWizard({ bundles, canonicalChain }: Props) {
  const router = useRouter()
  const [stepId, setStepId] = useState<StepId>('product')
  const [productId, setProductId] = useState<number | null>(null)
  const [version, setVersion] = useState<string>('1.0')
  const [castNumber, setCastNumber] = useState<string>('')
  const [itemSerial, setItemSerial] = useState<string>('')
  const [submitErr, setSubmitErr] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const bundle = useMemo(
    () => bundles.find((b) => b.product.id === productId) ?? null,
    [bundles, productId],
  )

  const stepIndex = STEPS.findIndex((s) => s.id === stepId)

  const canAdvance = useMemo(() => {
    if (stepId === 'product') return productId !== null
    if (stepId === 'process') return bundle !== null
    if (stepId === 'version') return version !== ''
    if (stepId === 'parameters') return bundle?.manifest !== null
    if (stepId === 'cast') return castNumber.trim().length > 0
    return false
  }, [stepId, productId, bundle, version, castNumber])

  function go(direction: 'next' | 'prev') {
    const idx = stepIndex + (direction === 'next' ? 1 : -1)
    if (idx < 0 || idx >= STEPS.length) return
    setStepId(STEPS[idx]!.id)
  }

  function submit() {
    if (!productId || !castNumber.trim()) return
    setSubmitErr(null)
    startTransition(async () => {
      const res = await createDraftAction({
        productId,
        dppVersion: version,
        castNumber: castNumber.trim(),
        itemSerial: itemSerial.trim() || undefined,
      })
      if (!res.ok) {
        setSubmitErr(res.error)
        return
      }
      router.push(`/console/create-passport/${res.draftId}`)
    })
  }

  return (
    <div className="mt-4">
      <Header
        stepIndex={stepIndex}
        stepId={stepId}
        setStepId={setStepId}
        furthestReached={furthestStep(stepIndex, productId, bundle)}
      />

      <div className="mt-6 min-w-0">
        <div className="panel p-6">
          {stepId === 'product' && (
            <ProductStep
              bundles={bundles}
              productId={productId}
              onPick={(id) => {
                setProductId(id)
                // Default to first locked version of that product if any
                const b = bundles.find((x) => x.product.id === id)
                if (b && b.availableVersions.length > 0) setVersion(b.availableVersions[0]!)
              }}
            />
          )}
          {stepId === 'process' && bundle && (
            <ProcessStepView bundle={bundle} canonicalChain={canonicalChain} />
          )}
          {stepId === 'version' && bundle && (
            <VersionStep bundle={bundle} version={version} setVersion={setVersion} />
          )}
          {stepId === 'parameters' && bundle && (
            <ParametersStep bundle={bundle} version={version} />
          )}
          {stepId === 'cast' && bundle && (
            <CastStep
              bundle={bundle}
              version={version}
              castNumber={castNumber}
              setCastNumber={setCastNumber}
              itemSerial={itemSerial}
              setItemSerial={setItemSerial}
            />
          )}
        </div>

        {submitErr && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-danger-bg)] bg-[var(--status-danger-bg)] px-3 py-2.5 text-[13px] text-[var(--status-danger-fg)]"
          >
            <CircleAlert className="h-4 w-4 shrink-0" />
            <span>{submitErr}</span>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => go('prev')}
            disabled={stepIndex === 0 || pending}
            className="btn-ghost"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <div className="flex items-center gap-3">
            <span className="tabular hidden text-[12px] text-[var(--fg-subtle)] sm:inline">
              Step {stepIndex + 1} of {STEPS.length}
            </span>
            {stepIndex < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => go('next')}
                disabled={!canAdvance || pending}
                className="btn-primary"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={!canAdvance || pending}
                className="btn-primary"
              >
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Create draft
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Header + step indicator ────────────────────────────────────────────────

function Header({
  stepIndex,
  stepId,
  setStepId,
  furthestReached,
}: {
  stepIndex: number
  stepId: StepId
  setStepId: (s: StepId) => void
  furthestReached: number
}) {
  return (
    <div>
      <h1 className="page-title">New passport</h1>
      <p className="page-lede">
        Five steps to a draft passport. Nothing is saved until you create the draft.
      </p>

      <nav aria-label="Wizard steps" className="mt-5">
        <ol className="flex items-center">
          {STEPS.map((s, i) => {
            const isCurrent = stepId === s.id
            const isPast = i < furthestReached && !isCurrent
            const reachable = i <= furthestReached
            return (
              <li key={s.id} className={`flex items-center ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => setStepId(s.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="group flex shrink-0 items-center gap-2 rounded-[var(--radius-md)] py-1 pr-1 text-left outline-none focus-visible:[box-shadow:var(--shadow-focus)] disabled:cursor-not-allowed"
                >
                  <span
                    className={[
                      'tabular grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition-colors',
                      isCurrent
                        ? 'bg-[var(--color-accent)] text-[var(--fg-on-accent)]'
                        : isPast
                          ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                          : 'border border-[var(--surface-border-strong)] bg-[var(--surface-raised)] text-[var(--fg-subtle)]',
                    ].join(' ')}
                  >
                    {isPast ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span
                    className={[
                      'hidden whitespace-nowrap text-[13px] md:inline',
                      isCurrent
                        ? 'font-semibold text-[var(--fg-default)]'
                        : reachable
                          ? 'font-medium text-[var(--fg-muted)] group-hover:text-[var(--fg-default)]'
                          : 'font-medium text-[var(--fg-subtle)]',
                    ].join(' ')}
                  >
                    {s.label}
                  </span>
                </button>
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden
                    className={`mx-3 h-px flex-1 ${
                      i < furthestReached ? 'bg-[var(--color-accent)]' : 'bg-[var(--surface-border)]'
                    }`}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </nav>
    </div>
  )
}

function furthestStep(
  currentIdx: number,
  productId: number | null,
  bundle: ProductBundle | null,
): number {
  // The user can navigate back-and-forth through visited steps but not skip ahead
  // beyond the gates. The simplest definition: furthestReached = currentIdx if
  // upstream gates pass, else the gate index.
  if (productId === null) return 0 // can only see step 0
  if (!bundle) return 1
  return Math.max(currentIdx, 1)
}

// ── Step 1: Product ─────────────────────────────────────────────────────────

function ProductStep({
  bundles,
  productId,
  onPick,
}: {
  bundles: ProductBundle[]
  productId: number | null
  onPick: (id: number) => void
}) {
  return (
    <section>
      <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">
        Which Hindustan Zinc product is this passport for?
      </h2>
      <p className="mt-1 max-w-[72ch] text-[13px] text-[var(--fg-subtle)]">
        Each product has its own production chain, grade specification, and locked Chem-X attribute
        roster across the six EF&nbsp;3.1 sustainability categories.
      </p>

      <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {bundles.map((b) => {
          const p = b.product
          const isSelected = productId === p.id
          const details = (p.details ?? {}) as Record<string, unknown>
          const industry =
            typeof details.primaryIndustry === 'string' ? details.primaryIndustry : null
          const site = typeof details.site === 'string' ? details.site : null

          const imageSrc =
            p.slug === 'zinc-ecozen' || p.slug === 'ecozen'
              ? '/products/ecozen.jpg'
              : p.slug === 'zinc-cgg' || p.slug === 'cgg-jumbo'
                ? '/products/zinc-cgg.jpg'
                : p.slug === 'lead' || p.slug === 'lead-pure-99-99'
                  ? '/products/lead.jpg'
                  : null

          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p.id)}
                className={[
                  'relative flex h-full w-full flex-col items-stretch overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--surface-raised)] text-left outline-none transition-colors focus-visible:[box-shadow:var(--shadow-focus)]',
                  isSelected
                    ? 'border-[var(--color-accent)] [box-shadow:inset_0_0_0_1px_var(--color-accent)]'
                    : 'border-[var(--surface-border)] hover:border-[var(--surface-border-strong)]',
                ].join(' ')}
              >
                {imageSrc && (
                  <div className="relative h-28 w-full overflow-hidden border-b border-[var(--surface-divider)] bg-[var(--surface-recessed)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageSrc} alt={p.name} className="h-full w-full object-cover" />
                    {isSelected && (
                      <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-[var(--color-accent)] text-[var(--fg-on-accent)]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                )}
                <div className="flex h-full flex-col items-start p-4">
                  <span className="mb-1 flex w-full items-center justify-between gap-2 text-[12px] font-medium text-[var(--fg-subtle)]">
                    {p.brand}
                    {!imageSrc && isSelected && (
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--color-accent)] text-[var(--fg-on-accent)]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </span>
                  <h3 className="text-[14px] font-semibold leading-snug text-[var(--fg-default)]">{p.name}</h3>
                  <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">
                    {p.alloyFamily}
                  </p>
                  {p.description && (
                    <p className="mt-2 line-clamp-2 text-[12px] leading-5 text-[var(--fg-muted)]">
                      {p.description}
                    </p>
                  )}
                  <dl className="mt-auto grid w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-[var(--surface-divider)] pt-3 text-[12px]">
                    {site && (
                      <>
                        <dt className="text-[var(--fg-subtle)]">Site</dt>
                        <dd className="text-right font-medium text-[var(--fg-default)]">{site}</dd>
                      </>
                    )}
                    <dt className="text-[var(--fg-subtle)]">Form</dt>
                    <dd className="text-right font-medium text-[var(--fg-default)]">
                      {p.form.replace(/_/g, ' ')}
                    </dd>
                    {industry && (
                      <>
                        <dt className="text-[var(--fg-subtle)]">Industry</dt>
                        <dd className="text-right font-medium text-[var(--fg-default)]">
                          {industry}
                        </dd>
                      </>
                    )}
                    <dt className="text-[var(--fg-subtle)]">Chain</dt>
                    <dd className="text-right font-medium text-[var(--fg-default)]">
                      {b.detail?.chain.length ?? p.chainStepIds.length} stages
                    </dd>
                    <dt className="text-[var(--fg-subtle)]">Versions</dt>
                    <dd className="flex justify-end gap-1">
                      {b.availableVersions.length === 0 ? (
                        <span className="text-[var(--fg-subtle)]">—</span>
                      ) : (
                        b.availableVersions.map((v) => (
                          <span
                            key={v}
                            className="tabular rounded-[var(--radius-sm)] bg-[var(--surface-recessed)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]"
                          >
                            v{v}
                          </span>
                        ))
                      )}
                    </dd>
                  </dl>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ── Step 2: Process ─────────────────────────────────────────────────────────

const TIER_PALETTE: Record<string, { bg: string; ring: string; label: string }> = {
  upstream: { bg: 'bg-[var(--color-trail-amber-soft)]', ring: 'border-[var(--color-trail-amber)]', label: 'Upstream' },
  production: { bg: 'bg-[var(--status-info-bg)]', ring: 'border-[var(--chart-2)]', label: 'Production' },
  downstream: { bg: 'bg-[var(--status-success-bg)]', ring: 'border-[var(--color-accent)]', label: 'Downstream' },
  verification: { bg: 'bg-[var(--status-neutral-bg)]', ring: 'border-[var(--fg-subtle)]', label: 'Verification' },
}

function tierStyle(tier: string) {
  return (
    TIER_PALETTE[tier] ?? {
      bg: 'bg-[var(--surface-hover)]',
      ring: 'border-[var(--surface-border)]',
      label: tier,
    }
  )
}

function stepIcon(slug: string) {
  if (slug === 'mining') return Database
  if (slug === 'refining') return FlaskConical
  if (slug === 'anode_production') return FlaskConical
  if (slug === 'power_generation') return Plug
  if (slug === 'smelting') return Sparkles
  if (slug === 'alloying') return FlaskConical
  if (slug === 'casting') return Workflow
  if (slug === 'homogenisation') return Workflow
  if (slug === 'lab_qc') return FileCheck
  if (slug === 'semis') return Workflow
  if (slug === 'packaging') return Package
  if (slug === 'verification') return Lock
  if (slug === 'customer') return Truck
  return Circle
}

function ProcessStepView({
  bundle,
  canonicalChain,
}: {
  bundle: ProductBundle
  canonicalChain: ProcessStep[]
}) {
  const fallbackChain: ProductChainStep[] = bundle.product.chainStepIds.flatMap(
    (id, i): ProductChainStep[] => {
      const step = canonicalChain.find((s) => s.id === id)
      if (!step) return []
      return [
        {
          stepId: id,
          slug: step.slug,
          name: step.name,
          tier: step.tier,
          ordinal: i + 1,
          description: step.description,
          notes: null as string | null,
        },
      ]
    },
  )
  const chain: ProductChainStep[] = bundle.detail?.chain ?? fallbackChain

  const slug = bundle.product.slug
  const heroSrc =
    slug === 'zinc-ecozen' || slug === 'ecozen'
      ? '/products/ecozen.jpg'
      : slug === 'zinc-cgg' || slug === 'cgg-jumbo'
        ? '/products/zinc-cgg.jpg'
        : slug === 'lead' || slug === 'lead-pure-99-99'
          ? '/products/lead.jpg'
          : null

  // Default-focus the first production-tier stage so the canvas opens with a
  // visually anchored focal point rather than the head of the chain (mining).
  const defaultFocus =
    chain.find((c) => c.tier === 'production')?.stepId ?? chain[0]?.stepId ?? null
  const [focusedId, setFocusedId] = useState<number | null>(defaultFocus)
  const focused = chain.find((c) => c.stepId === focusedId) ?? chain[0]

  // Per-step monitoring + attribute roll-up. Attributes come from the locked
  // manifest (when one exists); data sources come from the product detail.
  const dataSourcesByStep = new Map<number, DataSource[]>()
  for (const ds of bundle.detail?.dataSources ?? []) {
    const arr = dataSourcesByStep.get(ds.stepId) ?? []
    arr.push(ds)
    dataSourcesByStep.set(ds.stepId, arr)
  }
  const attrCountByStep = new Map<number, number>()
  for (const s of bundle.fullManifest?.stepsWithAttrs ?? bundle.manifest?.stepsWithAttrs ?? []) {
    attrCountByStep.set(s.stepId, s.attributes.length)
  }

  return (
    <section>
      <style>{PROCESS_3D_CSS}</style>

      {heroSrc && (
        <div className="relative mb-5 h-32 overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-recessed)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={heroSrc} alt={bundle.product.name} className="h-full w-full object-cover" />
          {/* Legibility scrim for the caption, not decoration */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
          <div className="absolute bottom-0 left-0 p-5 text-white">
            <p className="text-[12px] text-white/80">
              {bundle.product.brand} · {bundle.product.alloyFamily}
            </p>
            <p className="mt-0.5 text-[16px] font-semibold leading-tight">{bundle.product.name}</p>
          </div>
        </div>
      )}

      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">Production chain</h2>
        <p className="tabular text-[12px] text-[var(--fg-subtle)]">{chain.length} stages</p>
      </div>
      <p className="mt-1 max-w-[72ch] text-[13px] text-[var(--fg-subtle)]">
        Every ingot has a lineage. Click any stage to focus its branch — mining and power
        converge into smelting, casting feeds packaging through QC, and verification sits as a
        side-branch validating the dispatch. Each node feeds attributes into the passport you
        author in step 5.
      </p>

      <ProcessGenealogyTree
        chain={chain}
        focusedId={focused?.stepId ?? null}
        onFocus={setFocusedId}
        attrCountByStep={attrCountByStep}
        dataSourcesByStep={dataSourcesByStep}
      />

      {/* Focused stage detail panel */}
      {focused && (
        <ProcessFocusedDetail
          step={focused}
          totalSteps={chain.length}
          sources={dataSourcesByStep.get(focused.stepId) ?? []}
          attrCount={attrCountByStep.get(focused.stepId) ?? 0}
        />
      )}
    </section>
  )
}

/**
 * Genealogy-tree topology for the canonical 11-stage HZL production
 * chain. Slugs map to (col, row, parentSlugs); columns are 0..2 in a
 * 3-column grid, rows grow downward. The tree shows branching inputs
 * (mining concentrate + power both feed smelting), the main trunk
 * through smelting → alloying → casting → packaging, and side
 * branches (lab QC validating casting, third-party verification
 * validating packaging).
 */
const TREE_TOPOLOGY: Record<
  string,
  { col: number; row: number; parentSlugs: string[] }
> = {
  mining:           { col: 0, row: 0, parentSlugs: [] },
  power_generation: { col: 2, row: 0, parentSlugs: [] },
  concentration:    { col: 0, row: 1, parentSlugs: ['mining'] },
  beneficiation:    { col: 0, row: 1, parentSlugs: ['mining'] },
  roasting:         { col: 0, row: 2, parentSlugs: ['concentration', 'beneficiation'] },
  refining:         { col: 0, row: 2, parentSlugs: ['concentration', 'beneficiation'] },
  smelting:         { col: 1, row: 3, parentSlugs: ['roasting', 'refining', 'power_generation'] },
  alloying:         { col: 1, row: 4, parentSlugs: ['smelting'] },
  casting:          { col: 1, row: 5, parentSlugs: ['alloying', 'smelting'] },
  homogenisation:   { col: 1, row: 5, parentSlugs: ['alloying', 'smelting'] },
  lab_qc:           { col: 2, row: 5, parentSlugs: ['casting', 'homogenisation'] },
  semis:            { col: 1, row: 6, parentSlugs: ['casting', 'homogenisation'] },
  packaging:        { col: 1, row: 6, parentSlugs: ['casting', 'homogenisation', 'lab_qc'] },
  verification:     { col: 2, row: 6, parentSlugs: ['packaging'] },
  customer:         { col: 1, row: 7, parentSlugs: ['packaging', 'verification'] },
}

interface PositionedNode {
  step: ProductChainStep
  col: number
  row: number
  cx: number
  cy: number
  parents: number[]
}

const TREE_COL_W = 240
const TREE_ROW_H = 152
const TREE_NODE_W = 196
const TREE_NODE_H = 122
const TREE_PAD_X = 24
const TREE_PAD_Y = 16

function buildTree(chain: ProductChainStep[]): {
  nodes: PositionedNode[]
  edges: { fromId: number; toId: number }[]
  width: number
  height: number
} {
  const slugById = new Map(chain.map((c) => [c.stepId, c.slug]))
  const idBySlug = new Map(chain.map((c) => [c.slug, c.stepId]))

  // Resolve each chain step to a tree position. If the slug isn't in the
  // topology, fall back to a flat row at the bottom (safety net).
  const positioned: PositionedNode[] = chain.map((step, i) => {
    const t = TREE_TOPOLOGY[step.slug]
    const fallbackRow = 8
    const fallbackCol = i % 3
    const col = t?.col ?? fallbackCol
    const row = t?.row ?? fallbackRow
    return {
      step,
      col,
      row,
      cx: TREE_PAD_X + col * TREE_COL_W + TREE_NODE_W / 2,
      cy: TREE_PAD_Y + row * TREE_ROW_H + TREE_NODE_H / 2,
      parents: (t?.parentSlugs ?? [])
        .map((s) => idBySlug.get(s))
        .filter((id): id is number => typeof id === 'number'),
    }
  })

  const edges: { fromId: number; toId: number }[] = []
  for (const node of positioned) {
    for (const parentId of node.parents) {
      if (slugById.has(parentId)) {
        edges.push({ fromId: parentId, toId: node.step.stepId })
      }
    }
  }

  const maxCol = Math.max(...positioned.map((p) => p.col))
  const maxRow = Math.max(...positioned.map((p) => p.row))
  const width = TREE_PAD_X * 2 + (maxCol + 1) * TREE_COL_W
  const height = TREE_PAD_Y * 2 + (maxRow + 1) * TREE_ROW_H
  return { nodes: positioned, edges, width, height }
}

function tierAccent(tier: string): string {
  return tier === 'upstream'
    ? 'var(--color-trail-amber)'
    : tier === 'production'
      ? 'var(--chart-2)'
      : tier === 'downstream'
        ? 'var(--color-accent)'
        : tier === 'verification'
          ? 'var(--fg-subtle)'
          : 'var(--fg-faint)'
}

/**
 * Genealogy-style tree visualisation. Mining + power converge into
 * smelting; the production trunk runs vertically; QC and third-party
 * verification branch off as validation gates. Each node is a card,
 * connected by curved bezier paths with an animated dashed flow.
 */
function ProcessGenealogyTree({
  chain,
  focusedId,
  onFocus,
  attrCountByStep,
  dataSourcesByStep,
}: {
  chain: ProductChainStep[]
  focusedId: number | null
  onFocus: (id: number) => void
  attrCountByStep: Map<number, number>
  dataSourcesByStep: Map<number, DataSource[]>
}) {
  const tree = useMemo(() => buildTree(chain), [chain])
  const nodeById = useMemo(
    () => new Map(tree.nodes.map((n) => [n.step.stepId, n])),
    [tree.nodes],
  )

  // Highlight the genealogy of the focused stage: every ancestor edge AND
  // every descendant edge that branches from the focused node.
  const highlightedEdges = useMemo(() => {
    if (focusedId == null) return new Set<string>()
    const hi = new Set<string>()
    const visitParents = (id: number) => {
      const node = nodeById.get(id)
      if (!node) return
      for (const p of node.parents) {
        const key = `${p}-${id}`
        if (hi.has(key)) continue
        hi.add(key)
        visitParents(p)
      }
    }
    const visitChildren = (id: number) => {
      tree.edges
        .filter((e) => e.fromId === id)
        .forEach((e) => {
          const key = `${e.fromId}-${e.toId}`
          if (hi.has(key)) return
          hi.add(key)
          visitChildren(e.toId)
        })
    }
    visitParents(focusedId)
    visitChildren(focusedId)
    return hi
  }, [focusedId, nodeById, tree.edges])

  // Smooth vertical bezier between two centers · we route the curve so it
  // hugs the source's bottom edge and the target's top edge.
  const edgePath = (fromId: number, toId: number): string => {
    const a = nodeById.get(fromId)
    const b = nodeById.get(toId)
    if (!a || !b) return ''
    const sx = a.cx
    const sy = a.cy + TREE_NODE_H / 2
    const ex = b.cx
    const ey = b.cy - TREE_NODE_H / 2
    // Control points: vertical first, then ease into the target column.
    const dy = Math.max(40, (ey - sy) / 2)
    return `M ${sx} ${sy} C ${sx} ${sy + dy}, ${ex} ${ey - dy}, ${ex} ${ey}`
  }

  return (
    <div className="tree-wrap" role="region" aria-label="Production genealogy tree">
      <div
        className="tree-canvas"
        style={{
          width: tree.width,
          height: tree.height,
        }}
      >
        {/* Vertical tier lanes painted as background gradients */}
        <div className="tree-lanes" aria-hidden>
          <span className="tree-lane tier-upstream" style={{ top: 0, height: TREE_ROW_H * 3 }}>
            <em>Upstream</em>
          </span>
          <span
            className="tree-lane tier-production"
            style={{ top: TREE_ROW_H * 3, height: TREE_ROW_H * 2.5 }}
          >
            <em>Production</em>
          </span>
          <span
            className="tree-lane tier-downstream"
            style={{ top: TREE_ROW_H * 5.5, height: TREE_ROW_H * 1.5 }}
          >
            <em>Downstream</em>
          </span>
          <span
            className="tree-lane tier-verification"
            style={{ top: TREE_ROW_H * 7, height: TREE_ROW_H }}
          >
            <em>Customer</em>
          </span>
        </div>

        {/* SVG layer · curved bezier connectors with animated dashes */}
        <svg
          className="tree-svg"
          width={tree.width}
          height={tree.height}
          viewBox={`0 0 ${tree.width} ${tree.height}`}
          aria-hidden
        >
          <defs>
            <linearGradient id="tree-edge-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--surface-border-strong)" />
              <stop offset="100%" stopColor="var(--surface-border-strong)" />
            </linearGradient>
            <linearGradient id="tree-edge-active" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--color-accent)" />
              <stop offset="100%" stopColor="var(--color-accent)" />
            </linearGradient>
          </defs>
          {tree.edges.map(({ fromId, toId }) => {
            const key = `${fromId}-${toId}`
            const isHi = highlightedEdges.has(key)
            return (
              <g key={key}>
                <path
                  d={edgePath(fromId, toId)}
                  className="tree-edge-bg"
                  fill="none"
                />
                <path
                  d={edgePath(fromId, toId)}
                  className={`tree-edge-flow ${isHi ? 'is-active' : ''}`}
                  fill="none"
                />
              </g>
            )
          })}
        </svg>

        {/* Node cards · positioned absolutely on the canvas */}
        {tree.nodes.map((n, i) => {
          const Icon = stepIcon(n.step.slug)
          const attrCount = attrCountByStep.get(n.step.stepId) ?? 0
          const sources = dataSourcesByStep.get(n.step.stepId) ?? []
          const isFocused = n.step.stepId === focusedId
          const accent = tierAccent(n.step.tier)
          return (
            <button
              key={n.step.stepId}
              type="button"
              onClick={() => onFocus(n.step.stepId)}
              aria-pressed={isFocused}
              aria-label={`Stage ${n.step.ordinal}: ${n.step.name}`}
              className={`tree-node tier-${n.step.tier} ${isFocused ? 'is-focused' : ''}`}
              style={{
                left: n.cx - TREE_NODE_W / 2,
                top: n.cy - TREE_NODE_H / 2,
                width: TREE_NODE_W,
                height: TREE_NODE_H,
                ['--accent' as string]: accent,
                ['--i' as string]: i,
              }}
            >
              <span className="tree-node-head">
                <span className="tree-node-num">{String(n.step.ordinal).padStart(2, '0')}</span>
                <span className="tree-node-tier">{tierStyle(n.step.tier).label}</span>
              </span>
              <span className="tree-node-icon-row">
                <span className="tree-node-icon">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="tree-node-name">{n.step.name}</span>
              </span>
              <span className="tree-node-meta">
                <span className="tree-node-attrs">
                  {attrCount > 0 ? `${attrCount} attr` : '— attr'}
                </span>
                <span className="tree-node-dots">
                  {sources.length === 0 ? (
                    <span className="tree-node-dot is-empty" title="No data source" />
                  ) : (
                    sources.slice(0, 3).map((s) => (
                      <span
                        key={s.id}
                        className={`tree-node-dot is-${monitorTone(s)}`}
                        title={`${connectorLabel(s)} · ${s.lastSyncStatus ?? 'never synced'}`}
                      />
                    ))
                  )}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Tier legend pill below the canvas */}
      <div className="tree-legend" aria-hidden>
        <span className="tree-legend-item tier-upstream"><i /> Upstream</span>
        <span className="tree-legend-item tier-production"><i /> Production</span>
        <span className="tree-legend-item tier-downstream"><i /> Downstream</span>
        <span className="tree-legend-item tier-verification"><i /> Verification</span>
      </div>
    </div>
  )
}

function ProcessFocusedDetail({
  step,
  totalSteps,
  sources,
  attrCount,
}: {
  step: ProductChainStep
  totalSteps: number
  sources: DataSource[]
  attrCount: number
}) {
  const t = tierStyle(step.tier)
  const Icon = stepIcon(step.slug)
  const granted = sources.filter((s) => s.permissionState === 'granted').length
  const healthy = sources.filter((s) => s.lastSyncStatus === 'success').length
  return (
    <article className="proc3d-detail">
      <div className="proc3d-detail-head">
        <span className={['proc3d-detail-icon', t.bg].join(' ')}>
          <Icon className="h-4 w-4 text-[var(--fg-default)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="tabular text-[12px] text-[var(--fg-subtle)]">
            Stage {step.ordinal} of {totalSteps}
          </p>
          <h3 className="text-[15px] font-semibold leading-tight text-[var(--fg-default)]">
            {step.name}
          </h3>
        </div>
        <span className="chip chip-neutral">{t.label}</span>
      </div>
      {step.description && (
        <p className="mt-3 text-[13px] leading-6 text-[var(--fg-muted)]">{step.description}</p>
      )}
      {step.notes && <p className="mt-2 text-[12px] text-[var(--fg-subtle)]">{step.notes}</p>}

      {/* Dynamic attributes + monitoring summary */}
      <dl className="mt-4 grid grid-cols-3 divide-x divide-[var(--surface-divider)] rounded-[var(--radius-md)] border border-[var(--surface-border)]">
        <div className="px-4 py-3">
          <dt className="text-[12px] text-[var(--fg-subtle)]">Attributes</dt>
          <dd className="tabular mt-1 text-[18px] font-semibold text-[var(--fg-default)]">
            {attrCount}
          </dd>
          <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">locked at this DPP version</p>
        </div>
        <div className="px-4 py-3">
          <dt className="text-[12px] text-[var(--fg-subtle)]">Data sources</dt>
          <dd className="tabular mt-1 text-[18px] font-semibold text-[var(--fg-default)]">
            {sources.length}
          </dd>
          <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">
            {granted} granted · {sources.length - granted} pending / denied
          </p>
        </div>
        <div className="px-4 py-3">
          <dt className="text-[12px] text-[var(--fg-subtle)]">Sync health</dt>
          <dd className="tabular mt-1 text-[18px] font-semibold text-[var(--fg-default)]">
            {sources.length === 0 ? '—' : `${healthy}/${sources.length}`}
          </dd>
          <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">
            {sources.length === 0 ? 'no sources to sync' : 'last sync succeeded'}
          </p>
        </div>
      </dl>

      {/* Per-source monitoring rows */}
      {sources.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {sources.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--surface-border)] px-3 py-2 text-[13px]"
            >
              <span
                className={`proc-tile-dot is-${monitorTone(s)} h-2.5 w-2.5 shrink-0`}
                aria-hidden
              />
              <span className="text-[12px] font-medium capitalize text-[var(--fg-subtle)]">
                {connectorLabel(s)}
              </span>
              <span className="text-[var(--fg-default)]">
                {s.supplierName ?? (s.origin === 'internal' ? 'Internal capture' : 'Third-party')}
              </span>
              {s.supplierDid && (
                <span className="font-mono tracking-[-0.01em] text-[11px]">
                  {s.supplierDid}
                </span>
              )}
              <span className="ml-auto flex items-center gap-2 text-[12px] text-[var(--fg-subtle)]">
                <span className="chip chip-neutral chip-plain capitalize">
                  {s.permissionState.replace(/_/g, ' ')}
                </span>
                <span title={s.lastSyncAt ?? 'never'}>
                  {s.lastSyncAt ? `synced ${relTime(s.lastSyncAt)}` : 'never synced'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-[var(--radius-md)] border border-dashed border-[var(--surface-border)] px-3 py-2.5 text-[12px] text-[var(--fg-subtle)]">
          No data source wired to this stage yet. Connect one in Integrations → Data sources{' '}
          to start monitoring this step's attributes automatically.
        </p>
      )}
    </article>
  )
}

function monitorTone(s: DataSource): 'ok' | 'warn' | 'error' | 'idle' {
  if (s.permissionState !== 'granted') return 'warn'
  if (s.lastSyncStatus === 'success') return 'ok'
  if (s.lastSyncStatus === 'error') return 'error'
  return 'idle'
}

function connectorLabel(s: DataSource): string {
  return (s.connectorKind ?? 'manual').replace(/_/g, ' ')
}

function relTime(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return iso
  const ms = Date.now() - t
  const sec = Math.round(ms / 1000)
  if (sec < 60) return `${sec}s ago`
  const min = Math.round(sec / 60)
  if (min < 60) return `${min}m ago`
  const hrs = Math.round(min / 60)
  if (hrs < 48) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  return `${days}d ago`
}

const PROCESS_3D_CSS = `
/* Calm pass (2026-12): hairline cards, static connectors, no lift / pulse /
 * marching dashes. Tier colour survives only as a 3px leading bar + icon ring. */
.proc-tile-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--surface-border);
}
.proc-tile-dot.is-ok    { background: var(--status-success-fg); }
.proc-tile-dot.is-warn  { background: var(--color-trail-amber); }
.proc-tile-dot.is-error { background: var(--status-danger-fg); }
.proc-tile-dot.is-idle  { background: var(--fg-faint); }
.proc-tile-dot.is-empty { background: transparent; border: 1px dashed var(--fg-faint); }

/* Focused detail panel */
.proc3d-detail {
  margin-top: 16px;
  padding: 16px 18px 18px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
}
.proc3d-detail-head { display: flex; align-items: center; gap: 12px; }
.proc3d-detail-icon {
  display: grid; place-items: center;
  width: 36px; height: 36px;
  border-radius: 9999px;
  flex-shrink: 0;
}

/* ── Genealogy tree ───────────────────────────────────────────────────── */
.tree-wrap { margin-top: 20px; }
.tree-canvas {
  position: relative;
  margin: 0 auto;
  border-radius: var(--radius-lg);
  background: var(--surface-recessed);
  border: 1px solid var(--surface-border);
  overflow: hidden;
}
.tree-lanes { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.tree-lane {
  position: absolute;
  left: 0; right: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 14px;
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--fg-subtle);
  border-top: 1px solid var(--surface-divider);
}
.tree-lane.tier-upstream { border-top-color: transparent; }
/* Lane label sits vertically in the right gutter so it never collides with
 * a node in the third column. */
.tree-lane em { font-style: normal; writing-mode: vertical-rl; transform: rotate(180deg); }

.tree-svg {
  position: absolute;
  top: 0; left: 0;
  z-index: 1;
  pointer-events: none;
  overflow: visible;
}
.tree-edge-bg {
  stroke: var(--surface-border-strong);
  stroke-width: 1.25;
  fill: none;
  stroke-linecap: round;
}
.tree-edge-flow {
  stroke: transparent;
  stroke-width: 1.5;
  fill: none;
  stroke-linecap: round;
  transition: stroke var(--motion-fast) var(--ease-standard);
}
.tree-edge-flow.is-active { stroke: var(--color-accent); stroke-width: 1.75; }

.tree-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 9px 14px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  text-align: left;
  cursor: pointer;
  --accent: var(--fg-faint);
  outline: none;
  transition: border-color var(--motion-fast) var(--ease-standard),
    box-shadow var(--motion-fast) var(--ease-standard);
}
.tree-node::before {
  content: "";
  position: absolute;
  top: 10px; bottom: 10px; left: 0;
  width: 3px;
  background: var(--accent);
  border-radius: 0 3px 3px 0;
}
.tree-node:hover { border-color: var(--surface-border-strong); }
.tree-node:focus-visible { box-shadow: var(--shadow-focus); }
.tree-node.is-focused {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
}

.tree-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tree-node-num {
  font-size: var(--text-label);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--fg-subtle);
}
.tree-node-tier {
  font-size: var(--text-label);
  font-weight: 500;
  color: var(--fg-subtle);
}
.tree-node-icon-row { display: flex; align-items: center; gap: 8px; }
.tree-node-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px; height: 26px;
  border-radius: 9999px;
  background: var(--surface-raised);
  border: 1.5px solid var(--accent);
  color: var(--fg-muted);
}
.tree-node.is-focused .tree-node-icon {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--fg-on-accent);
}
.tree-node-name {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--fg-default);
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.tree-node-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: auto;
  padding-top: 7px;
  font-size: var(--text-label);
  font-variant-numeric: tabular-nums;
  color: var(--fg-subtle);
  border-top: 1px solid var(--surface-divider);
}
.tree-node-attrs { font-weight: 500; }
.tree-node-dots { display: inline-flex; gap: 3px; align-items: center; }
.tree-node-dot {
  display: inline-block;
  width: 6px; height: 6px;
  border-radius: 9999px;
  background: var(--fg-faint);
}
.tree-node-dot.is-ok    { background: var(--status-success-fg); }
.tree-node-dot.is-warn  { background: var(--color-trail-amber); }
.tree-node-dot.is-error { background: var(--status-danger-fg); }
.tree-node-dot.is-idle  { background: var(--fg-faint); }
.tree-node-dot.is-empty { background: transparent; border: 1px dashed var(--fg-faint); }

.tree-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: center;
  margin-top: 12px;
}
.tree-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-xs);
  color: var(--fg-subtle);
}
.tree-legend-item i {
  display: inline-block;
  width: 3px; height: 12px;
  border-radius: 2px;
  background: var(--fg-faint);
}
.tree-legend-item.tier-upstream     i { background: var(--color-trail-amber); }
.tree-legend-item.tier-production   i { background: var(--chart-2); }
.tree-legend-item.tier-downstream   i { background: var(--color-accent); }
.tree-legend-item.tier-verification i { background: var(--fg-subtle); }

/* The tree keeps its geometry; scroll horizontally when it doesn't fit. */
.tree-wrap { overflow-x: auto; scrollbar-width: thin; }
`

// ── Step 3: Version ─────────────────────────────────────────────────────────

const VERSION_DELTAS: Record<string, { headline: string; bullets: string[] }> = {
  '1.0': {
    headline: 'Trust-building manifest',
    bullets: [
      'UPI · GS1 Digital Link',
      'Alloy chemistry (EN 573-3)',
      'CFP · ISO 14067 cradle-to-gate',
      'Recycled content (ASI CoC v2.1)',
      'Ed25519-signed W3C VC envelope',
    ],
  },
  '1.5': {
    headline: 'Cell telemetry + sourcing',
    bullets: [
      'Cell amperage & current efficiency',
      'AE frequency, anode quality',
      'Supplier sourcing detail',
      'ISO 17025 lab traceability',
    ],
  },
  '2': {
    headline: 'EU regulatory tier',
    bullets: [
      'CBAM Registry references',
      'Aluminium Delegated Act site CFP',
      'Guarantees of Origin (GoO)',
      'CBAM free-allocation logic',
    ],
  },
  '3': {
    headline: 'Circularity + end-of-life',
    bullets: [
      'GRS / RCS scrap mass-balance',
      'Spent pot-lining recycling',
      'End-of-life routing manifest',
      'Disassembly & repair guidance',
    ],
  },
  '4': {
    headline: 'Full PEF + biodiversity',
    bullets: [
      'Product Environmental Footprint (16 categories)',
      'Biodiversity impact score',
      'Water-stress weighted footprint',
      'Land-use change accounting',
    ],
  },
}

function VersionStep({
  bundle,
  version,
  setVersion,
}: {
  bundle: ProductBundle
  version: string
  setVersion: (v: string) => void
}) {
  const available = new Set(bundle.availableVersions)
  const [hovered, setHovered] = useState<string | null>(null)
  const fullSteps = bundle.fullManifest?.stepsWithAttrs ?? []
  const allAttrs = fullSteps.flatMap((s) => s.attributes)

  const totalsByVersion: Record<string, { total: number; mandatory: number; addedHere: number }> =
    {}
  for (const v of ALL_DPP_VERSIONS) {
    const upTo = ALL_DPP_VERSIONS.slice(
      0,
      ALL_DPP_VERSIONS.findIndex((x) => x.id === v.id) + 1,
    ).map((x) => x.id)
    const upToSet = new Set(upTo)
    const inScope = allAttrs.filter((a) => upToSet.has(a.version))
    const mandatory = inScope.filter((a) => a.necessity === 'mandatory').length
    const addedHere = allAttrs.filter((a) => a.version === v.id).length
    totalsByVersion[v.id] = { total: inScope.length, mandatory, addedHere }
  }

  const focusId = hovered ?? version
  const focusVersion = ALL_DPP_VERSIONS.find((v) => v.id === focusId) ?? ALL_DPP_VERSIONS[0]!
  const focusCounts = totalsByVersion[focusId] ?? { total: 0, mandatory: 0, addedHere: 0 }
  const focusDelta = VERSION_DELTAS[focusId] ?? { headline: '', bullets: [] }
  const focusIndex = ALL_DPP_VERSIONS.findIndex((v) => v.id === focusId)

  return (
    <section>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">
            Choose the DPP schema version
          </h2>
          <p className="mt-1 max-w-[68ch] text-[13px] text-[var(--fg-subtle)]">
            Versions are cumulative: each one layers new attributes onto the previous. Hover a
            version to preview it; select one to use it for{' '}
            <span className="font-medium text-[var(--fg-default)]">{bundle.product.name}</span>.
          </p>
        </div>
        <div className="hidden shrink-0 text-right md:block">
          <p className="text-[12px] text-[var(--fg-subtle)]">Selected</p>
          <p className="tabular text-[14px] font-semibold text-[var(--fg-default)]">DPP {version}</p>
        </div>
      </div>

      {/* Version selector */}
      <div
        className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
        role="radiogroup"
        aria-label="DPP version"
        onMouseLeave={() => setHovered(null)}
      >
        {ALL_DPP_VERSIONS.map((v, i) => {
          const enabled = available.has(v.id)
          const isSelected = version === v.id
          const isHovered = hovered === v.id
          const counts = totalsByVersion[v.id] ?? { total: 0, mandatory: 0, addedHere: 0 }
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              disabled={!enabled}
              onClick={() => enabled && setVersion(v.id)}
              onMouseEnter={() => setHovered(v.id)}
              onFocus={() => setHovered(v.id)}
              onBlur={() => setHovered(null)}
              aria-checked={isSelected}
              aria-label={`${v.label} · ${v.tagline}`}
              className={[
                'flex min-h-[112px] flex-col items-start gap-1 rounded-[var(--radius-lg)] border bg-[var(--surface-raised)] p-3 text-left outline-none transition-colors focus-visible:[box-shadow:var(--shadow-focus)]',
                isSelected
                  ? 'border-[var(--color-accent)] [box-shadow:inset_0_0_0_1px_var(--color-accent)]'
                  : isHovered && enabled
                    ? 'border-[var(--surface-border-strong)]'
                    : 'border-[var(--surface-border)]',
                enabled ? 'cursor-pointer' : 'cursor-not-allowed bg-[var(--surface-recessed)]',
              ].join(' ')}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span
                  className={`text-[14px] font-semibold ${
                    enabled ? 'text-[var(--fg-default)]' : 'text-[var(--fg-subtle)]'
                  }`}
                >
                  {v.label}
                </span>
                {isSelected ? (
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--color-accent)] text-[var(--fg-on-accent)]">
                    <Check className="h-3 w-3" />
                  </span>
                ) : !enabled || v.status !== 'available' ? (
                  <Lock className="h-3.5 w-3.5 text-[var(--fg-faint)]" aria-hidden />
                ) : null}
              </span>
              <span className="tabular text-[12px] text-[var(--fg-subtle)]">
                {counts.total > 0 ? `${counts.total} attributes` : '—'}
                {counts.addedHere > 0 && i > 0 ? (
                  <span className="text-[var(--color-accent)]"> · +{counts.addedHere}</span>
                ) : null}
              </span>
              <span className="mt-auto pt-2">
                {enabled && v.status === 'available' ? (
                  <span className="chip chip-success">Available</span>
                ) : (
                  <span className="chip chip-neutral">Planned</span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      {/* Comparison panel */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
        <article className="rounded-[var(--radius-lg)] border border-[var(--surface-border)] p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-[var(--fg-subtle)]">
              {hovered && hovered !== version ? 'Previewing' : 'Selected'}
            </p>
            <span
              className={`chip ${focusVersion.status === 'available' ? 'chip-success' : 'chip-neutral'}`}
            >
              {focusVersion.status === 'available' ? 'Locked and ready' : 'Coming soon'}
            </span>
          </div>
          <h3 className="mt-1 text-[18px] font-semibold leading-tight text-[var(--fg-default)]">
            {focusVersion.label}
          </h3>
          <p className="text-[13px] text-[var(--fg-subtle)]">{focusDelta.headline}</p>

          <dl className="mt-4 grid grid-cols-3 divide-x divide-[var(--surface-divider)] rounded-[var(--radius-md)] border border-[var(--surface-border)]">
            <div className="px-3 py-2.5">
              <dt className="text-[12px] text-[var(--fg-subtle)]">Attributes</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold text-[var(--fg-default)]">
                {focusCounts.total || '—'}
              </dd>
            </div>
            <div className="px-3 py-2.5">
              <dt className="text-[12px] text-[var(--fg-subtle)]">Mandatory</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold text-[var(--fg-default)]">
                {focusCounts.mandatory || '—'}
              </dd>
            </div>
            <div className="px-3 py-2.5">
              <dt className="text-[12px] text-[var(--fg-subtle)]">New in this version</dt>
              <dd className="tabular mt-0.5 text-[18px] font-semibold text-[var(--fg-default)]">
                {focusCounts.addedHere ? `+${focusCounts.addedHere}` : '—'}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[12px] font-medium text-[var(--fg-subtle)]">
            What this version adds
          </p>
          <ul className="mt-2 space-y-1.5 text-[13px] text-[var(--fg-muted)]">
            {focusDelta.bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-faint)]" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          {focusVersion.id !== version && available.has(focusVersion.id) && (
            <button
              type="button"
              onClick={() => setVersion(focusVersion.id)}
              className="btn-ghost mt-5"
            >
              Use {focusVersion.label}
            </button>
          )}
        </article>

        <article className="rounded-[var(--radius-lg)] border border-[var(--surface-border)]">
          <div className="border-b border-[var(--surface-divider)] px-4 py-3">
            <p className="text-[13px] font-semibold text-[var(--fg-default)]">Roadmap</p>
            <p className="text-[12px] text-[var(--fg-subtle)]">
              Choosing a lower version doesn&rsquo;t rule out the later ones.
            </p>
          </div>
          <ul className="divide-y divide-[var(--surface-divider)]">
            {ALL_DPP_VERSIONS.map((v, i) => {
              const counts = totalsByVersion[v.id] ?? { total: 0, mandatory: 0, addedHere: 0 }
              const delta = VERSION_DELTAS[v.id] ?? { headline: '', bullets: [] }
              const isFocus = v.id === focusId
              const isCurrent = v.id === version
              return (
                <li
                  key={v.id}
                  className={`flex items-center gap-3 px-4 py-2.5 ${
                    isFocus ? 'bg-[var(--surface-selected)]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--fg-default)]">
                      {v.label}
                      {isCurrent && <span className="chip chip-success">Selected</span>}
                    </p>
                    <p className="truncate text-[12px] text-[var(--fg-subtle)]">{delta.headline}</p>
                  </div>
                  {counts.addedHere > 0 && i > 0 && (
                    <span className="tabular text-[12px] text-[var(--fg-subtle)]">
                      +{counts.addedHere}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </article>
      </div>
    </section>
  )
}

// ── Step 4: Parameters ─────────────────────────────────────────────────────

function ParametersStep({ bundle, version }: { bundle: ProductBundle; version: string }) {
  const manifest = bundle.manifest
  const steps = manifest?.stepsWithAttrs ?? []
  const totalAttrs = steps.reduce((acc, s) => acc + s.attributes.length, 0)
  const mandatoryCount = steps.reduce(
    (acc, s) => acc + s.attributes.filter((a) => a.necessity === 'mandatory').length,
    0,
  )

  if (!manifest) {
    return (
      <section>
        <p className="text-[13px] text-[var(--fg-muted)]">
          No locked manifest found for {bundle.product.name} at v{version}.
        </p>
      </section>
    )
  }

  return (
    <section>
      <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">
        Parameter roster · {totalAttrs} attributes at DPP {manifest.version}
      </h2>
      <p className="mt-1 max-w-[72ch] text-[13px] text-[var(--fg-subtle)]">
        These are the data points this passport will collect. The roster was locked for{' '}
        {bundle.product.name} during onboarding · {mandatoryCount} mandatory,{' '}
        {totalAttrs - mandatoryCount} recommended/voluntary.
      </p>

      <div className="mt-5 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--surface-border)]">
        <ul className="divide-y divide-[var(--surface-divider)]">
          {steps.map((s) => (
            <ParameterStepRow key={s.stepId} step={s} />
          ))}
        </ul>
      </div>
    </section>
  )
}

function ParameterStepRow({ step }: { step: ManifestStep }) {
  const [expanded, setExpanded] = useState(false)
  const t = tierStyle(step.tier)
  const Icon = stepIcon(step.slug)
  const mandatory = step.attributes.filter((a) => a.necessity === 'mandatory').length
  const optional = step.attributes.length - mandatory
  return (
    <li>
      <button
        type="button"
        onClick={() => setExpanded((x) => !x)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-[var(--surface-hover)] focus-visible:[box-shadow:inset_0_0_0_2px_var(--color-accent)]"
      >
        <span className={['flex h-7 w-7 items-center justify-center rounded-full', t.bg].join(' ')}>
          <Icon className="h-3.5 w-3.5 text-[var(--fg-default)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-[var(--fg-default)]">
            {step.name}
          </span>
          <span className="tabular block text-[12px] text-[var(--fg-subtle)]">
            {mandatory} mandatory · {optional} recommended/voluntary
          </span>
        </span>
        <ChevronRight
          className={[
            'h-4 w-4 shrink-0 text-[var(--fg-subtle)] transition-transform',
            expanded ? 'rotate-90' : '',
          ].join(' ')}
        />
      </button>

      {expanded && step.attributes.length > 0 && (
        <ul className="border-t border-[var(--surface-divider)] bg-[var(--surface-recessed)] px-4 py-2 pl-14 text-[13px]">
          {step.attributes.map((a) => (
            <li key={a.id} className="flex items-start gap-3 py-1.5">
              <span
                className={[
                  'mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  a.necessity === 'mandatory'
                    ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
                    : 'bg-[var(--status-neutral-bg)] text-[var(--fg-subtle)]',
                ].join(' ')}
              >
                {a.necessity === 'mandatory' ? '!' : '·'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[var(--fg-default)]">{a.label}</span>
                <span className="font-mono tracking-[-0.01em] block break-all text-[11px] text-[var(--fg-subtle)]">
                  {a.attributePath}
                </span>
                {a.regulatoryAnchor && (
                  <span className="mt-1 inline-block rounded-[var(--radius-sm)] bg-[var(--status-neutral-bg)] px-1.5 py-0.5 text-[11px] text-[var(--fg-muted)]">
                    {a.regulatoryAnchor}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

// ── Step 5: Cast info ─────────────────────────────────────────────────────

function CastStep({
  bundle,
  version,
  castNumber,
  setCastNumber,
  itemSerial,
  setItemSerial,
}: {
  bundle: ProductBundle
  version: string
  castNumber: string
  setCastNumber: (v: string) => void
  itemSerial: string
  setItemSerial: (v: string) => void
}) {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return (
    <section>
      <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">Identify this passport</h2>
      <p className="mt-1 max-w-[72ch] text-[13px] text-[var(--fg-subtle)]">
        A passport is one cast of {bundle.product.name} (DPP {version}). The cast number anchors all
        data you enter from here on.
      </p>

      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 rounded-[var(--radius-lg)] border border-[var(--surface-border)] px-4 py-3.5 sm:grid-cols-3">
        <Summary label="Product" value={bundle.product.name} />
        <Summary label="Brand" value={bundle.product.brand} />
        <Summary label="Form" value={bundle.product.form.replace(/_/g, ' ')} />
        <Summary label="Grade family" value={bundle.product.alloyFamily} />
        <Summary label="DPP version" value={`v${version}`} />
        <Summary label="Stages" value={`${bundle.detail?.chain.length ?? 0}`} />
      </dl>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Cast number" required hint="Required to create the draft.">
          <input
            type="text"
            value={castNumber}
            onChange={(e) => setCastNumber(e.target.value)}
            placeholder={`e.g. C-${today}-12345`}
            className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-3 text-[13px] text-[var(--fg-default)] outline-none transition-colors placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
          />
        </Field>
        <Field label="Item serial" hint="Optional.">
          <input
            type="text"
            value={itemSerial}
            onChange={(e) => setItemSerial(e.target.value)}
            placeholder="e.g. EB-001"
            className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-3 text-[13px] text-[var(--fg-default)] outline-none transition-colors placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
          />
        </Field>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--surface-recessed)] px-3 py-2.5 text-[12px] leading-5 text-[var(--fg-muted)]">
        <CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)]" />
        <span>
          After clicking <strong>Create draft</strong>, you&rsquo;ll move to the data-entry step
          where each parameter can be filled by manual entry, IoT pull, library preset, or external
          assignment to a colleague or supplier.
        </span>
      </div>
    </section>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-[var(--fg-subtle)]">{label}</dt>
      <dd className="mt-0.5 text-[13px] font-medium text-[var(--fg-default)]">{value}</dd>
    </div>
  )
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1 text-[13px] font-medium text-[var(--fg-default)]">
        {label}
        {required && (
          <span className="text-[var(--status-danger-fg)]" aria-hidden>
            *
          </span>
        )}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-[12px] text-[var(--fg-subtle)]">{hint}</span>}
    </label>
  )
}

// suppress unused-import lint warnings on icons referenced by stepIcon helper.
const _retain = { CircleDashed, CircleDot, Library, UserPlus }
void _retain
