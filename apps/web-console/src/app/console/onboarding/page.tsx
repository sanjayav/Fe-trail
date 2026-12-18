import type { Route } from 'next'
import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { CheckCircle2, ChevronRight, CircleDashed, Database, Lock, Package, Plug, RefreshCw } from 'lucide-react'

import {
  DPP_VERSIONS,
  fetchProductDetail,
  fetchProductManifest,
  fetchProductReadiness,
  listProductPortfolio,
  lockProductDppConfig,
  saveProductDppConfig,
  seedProductConfiguration,
  setProductDataSourcePermission,
  upsertProductDataSource,
  type DataSource,
  type DataSourceInput,
  type ManifestStep,
  type ProductDetail,
  type ProductManifest,
  type ProductPortfolio,
  type ProductReadiness,
  type ProductSummary,
} from '@/lib/product-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Search = {
  product?: string | string[]
  version?: string | string[]
}

export default async function OnboardingPage({ searchParams }: { searchParams?: Promise<Search> }) {
  const params = (await searchParams) ?? {}
  const portfolio = await listProductPortfolio()

  if (!portfolio) {
    return (
      <Shell>
        <UnavailablePanel />
      </Shell>
    )
  }

  const productId = selectedProductId(params.product, portfolio)
  const version = selectedVersion(params.version)
  const selected = portfolio.products.find((p) => p.id === productId) ?? portfolio.products[0]
  const [detail, manifest, readiness] = selected
    ? await Promise.all([
        fetchProductDetail(selected.id),
        fetchProductManifest(selected.id, version),
        fetchProductReadiness(selected.id, version),
      ])
    : [null, null, null]

  return (
    <Shell>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Product setup</h1>
          <p className="page-lede">
            Curate HZL&apos;s zinc and lead portfolio, value-chain evidence, source ownership,
            permissions and data-collection readiness for passport go-live.
          </p>
        </div>
        <form action={seedAction}>
          <button type="submit" className="btn-ghost">
            <RefreshCw className="h-3.5 w-3.5" />
            Seed portfolio
          </button>
        </form>
      </header>

      {portfolio.products.length === 0 ? (
        <EmptyPortfolio />
      ) : (
        <div className="space-y-6">
          <ReadinessStrip
            portfolio={portfolio}
            detail={detail}
            manifest={manifest}
            readiness={readiness}
          />
          <PortfolioPanel
            portfolio={portfolio}
            selectedProductId={selected?.id}
            selectedVersion={version}
          />
          {selected && (
            <SelectedProduct
              product={selected}
              version={version}
              detail={detail}
              readiness={readiness}
            />
          )}
          {selected && detail && manifest && readiness && (
            <>
              <RoutePanel product={selected} detail={detail} version={version} />
              <ManifestPanel product={selected} manifest={manifest} version={version} />
              <SourcesPanel detail={detail} readiness={readiness} version={version} />
            </>
          )}
        </div>
      )}
    </Shell>
  )
}

async function seedAction() {
  'use server'
  await seedProductConfiguration()
  revalidatePath('/console/onboarding')
  redirect('/console/onboarding')
}

async function saveManifestAction(formData: FormData) {
  'use server'
  const productId = numberValue(formData.get('productId'))
  const version = stringValue(formData.get('version')) || '1.0'
  if (!productId) redirect('/console/onboarding')
  await saveProductDppConfig(productId, version, selectionsFromForm(formData))
  revalidatePath('/console/onboarding')
  redirect(`/console/onboarding?product=${productId}&version=${version}`)
}

async function saveAndLockManifestAction(formData: FormData) {
  'use server'
  const productId = numberValue(formData.get('productId'))
  const version = stringValue(formData.get('version')) || '1.0'
  if (!productId) redirect('/console/onboarding')
  await saveProductDppConfig(productId, version, selectionsFromForm(formData))
  await lockProductDppConfig(productId, version)
  revalidatePath('/console/onboarding')
  redirect(`/console/onboarding?product=${productId}&version=${version}`)
}

async function upsertSourceAction(formData: FormData) {
  'use server'
  const productId = numberValue(formData.get('productId'))
  const stepId = numberValue(formData.get('processStepId'))
  const version = stringValue(formData.get('version')) || '1.0'
  if (!productId || !stepId) redirect('/console/onboarding')

  const connectorConfig: Record<string, unknown> = {}
  for (const key of ['endpoint', 'dataset', 'notes']) {
    const value = blankToNull(formData.get(`connector_${key}`))
    if (value) connectorConfig[key] = value
  }

  await upsertProductDataSource(productId, {
    process_step_id: stepId,
    origin: sourceOrigin(formData.get('origin')),
    supplier_name: blankToNull(formData.get('supplierName')),
    supplier_did: blankToNull(formData.get('supplierDid')),
    connector_kind: blankToNull(formData.get('connectorKind')),
    connector_config: connectorConfig,
  })
  revalidatePath('/console/onboarding')
  redirect(`/console/onboarding?product=${productId}&version=${version}`)
}

async function applyDefaultSourcesAction(formData: FormData) {
  'use server'
  const productId = numberValue(formData.get('productId'))
  const version = stringValue(formData.get('version')) || '1.0'
  if (!productId) redirect('/console/onboarding')

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('step:')) continue
    const stepId = numberValue(key.slice('step:'.length))
    const stepSlug = stringValue(value)
    if (!stepId || !stepSlug) continue
    const source = await upsertProductDataSource(productId, {
      process_step_id: stepId,
      ...defaultSourceForStep(stepSlug),
    })
    if (source?.origin === 'third_party' && source.permissionState === 'not_requested') {
      await setProductDataSourcePermission(source.id, 'requested')
    }
  }

  revalidatePath('/console/onboarding')
  redirect(`/console/onboarding?product=${productId}&version=${version}`)
}

async function transitionPermissionAction(formData: FormData) {
  'use server'
  const productId = numberValue(formData.get('productId'))
  const sourceId = numberValue(formData.get('sourceId'))
  const version = stringValue(formData.get('version')) || '1.0'
  const state = permissionState(formData.get('state'))
  if (!productId || !sourceId) redirect('/console/onboarding')
  await setProductDataSourcePermission(sourceId, state)
  revalidatePath('/console/onboarding')
  redirect(`/console/onboarding?product=${productId}&version=${version}`)
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="page">{children}</div>
}

function ReadinessStrip({
  portfolio,
  detail,
  manifest,
  readiness,
}: {
  portfolio: ProductPortfolio
  detail: ProductDetail | null
  manifest: ProductManifest | null
  readiness: ProductReadiness | null
}) {
  const totalAttrs =
    manifest?.stepsWithAttrs.reduce((sum, step) => sum + step.attributes.length, 0) ?? 0
  const mandatoryAttrs =
    manifest?.stepsWithAttrs.reduce(
      (sum, step) => sum + step.attributes.filter((attr) => attr.necessity === 'mandatory').length,
      0,
    ) ?? 0
  const lockedProducts = portfolio.products.filter((p) =>
    p.dppConfigs.some((cfg) => cfg.state === 'locked'),
  ).length
  return (
    <section
      className="kpi-strip max-lg:!grid-flow-row max-lg:grid-cols-2"
      aria-label="Setup summary"
    >
      <div className="kpi">
        <p className="kpi-label">Products</p>
        <p className="kpi-value">{portfolio.products.length}</p>
        <p className="kpi-meta">{lockedProducts} with a locked manifest</p>
      </div>
      <div className="kpi">
        <p className="kpi-label">Value-chain steps</p>
        <p className="kpi-value">{detail?.chain.length ?? 0}</p>
        <p className="kpi-meta">Selected product, mining to delivery</p>
      </div>
      <div className="kpi">
        <p className="kpi-label">Passport attributes</p>
        <p className="kpi-value">{totalAttrs}</p>
        <p className="kpi-meta">{mandatoryAttrs} mandatory in version scope</p>
      </div>
      <div className="kpi">
        <p className="kpi-label">Go-live gate</p>
        <p className="kpi-value">{readiness?.ready ? 'Ready' : 'Open'}</p>
        <p
          className={`kpi-meta ${
            readiness?.ready ? '!text-[var(--status-success-fg)]' : '!text-[var(--status-warn-fg)]'
          }`}
        >
          ESPR, CBAM, IZA Zinc Mark and CFP evidence
        </p>
      </div>
    </section>
  )
}

function PortfolioPanel({
  portfolio,
  selectedProductId,
  selectedVersion,
}: {
  portfolio: ProductPortfolio
  selectedProductId?: number
  selectedVersion: string
}) {
  return (
    <section className="panel">
      <SectionHead
        step={1}
        title="Portfolio"
        sub={`${portfolio.products.length} products · ${portfolio.canonicalChain.length} canonical process steps · select a product to configure`}
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Family</th>
              <th>Form</th>
              <th className="text-right">Chain steps</th>
              <th>Manifests</th>
              <th aria-label="Select" />
            </tr>
          </thead>
          <tbody>
            {portfolio.products.map((product) => {
              const isSelected = product.id === selectedProductId
              const locked = product.dppConfigs
                .filter((cfg) => cfg.state === 'locked')
                .map((cfg) => cfg.version)
              const href = `/console/onboarding?product=${product.id}&version=${selectedVersion}` as Route
              return (
                <tr
                  key={product.id}
                  className={isSelected ? '!bg-[var(--surface-selected)]' : undefined}
                  aria-current={isSelected ? 'true' : undefined}
                >
                  <td className="max-w-[420px]">
                    <Link href={href} className="block min-w-0">
                      <span className="block truncate font-medium text-[var(--fg-default)]">
                        {product.name}
                      </span>
                      <span
                        className="block truncate text-[12px] text-[var(--fg-subtle)]"
                        title={product.description ?? undefined}
                      >
                        {product.brand}
                        {product.description ? ` · ${product.description}` : ''}
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{product.alloyFamily}</td>
                  <td className="whitespace-nowrap capitalize">{product.form.replace(/_/g, ' ')}</td>
                  <td className="tabular text-right">{product.chainStepIds.length}</td>
                  <td className="whitespace-nowrap">
                    {locked.length ? (
                      <span className="chip chip-success">
                        {locked.length === 1 ? `v${locked[0]} locked` : `${locked.length} locked`}
                      </span>
                    ) : (
                      <span className="chip chip-neutral">Draft</span>
                    )}
                  </td>
                  <td className="w-[1%] whitespace-nowrap text-right">
                    {isSelected ? (
                      <span className="text-[12px] font-medium text-[var(--color-accent)]">
                        Selected
                      </span>
                    ) : (
                      <Link
                        href={href}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
                      >
                        Configure <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <details className="group border-t border-[var(--surface-divider)]">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-[18px] py-3 text-[13px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg-default)] [&::-webkit-details-marker]:hidden">
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
          Canonical zinc and lead value chain
          <span className="font-normal text-[var(--fg-subtle)]">
            · {portfolio.canonicalChain.length} steps
          </span>
        </summary>
        <ol className="grid gap-x-6 gap-y-2 px-[18px] pb-4 sm:grid-cols-2 xl:grid-cols-3">
          {portfolio.canonicalChain.map((step) => (
            <li key={step.id} className="flex items-baseline gap-3 text-[13px]">
              <span className="tabular w-5 shrink-0 text-right text-[12px] text-[var(--fg-subtle)]">
                {step.ordinal}
              </span>
              <span className="min-w-0 truncate text-[var(--fg-default)]">{step.name}</span>
              <span className="ml-auto shrink-0 text-[12px] text-[var(--fg-subtle)]">{step.tier}</span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  )
}

function SelectedProduct({
  product,
  version,
  detail,
  readiness,
}: {
  product: ProductSummary
  version: string
  detail: ProductDetail | null
  readiness: ProductReadiness | null
}) {
  const configs = detail?.dppConfigs ?? product.dppConfigs
  const activeConfig = configs.find((cfg) => cfg.version === version)
  const sourceCount = detail?.dataSources.length ?? 0
  const chainCount = detail?.chain.length ?? product.chainStepIds.length
  const gates = readiness
    ? [
        { label: 'Passport manifest locked', ok: readiness.configLocked },
        { label: 'Refinery, smelter and casthouse sources mapped', ok: readiness.everyStepHasSource },
        { label: 'Verifier and upstream permissions granted', ok: readiness.thirdPartyGranted },
      ]
    : []
  return (
    <section className="panel" aria-label="Selected product">
      <div className="flex flex-wrap items-center justify-between gap-4 px-[18px] py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--fg-default)]">
              {product.name}
            </h2>
            <span className={`chip ${activeConfig?.state === 'locked' ? 'chip-success' : 'chip-neutral'}`}>
              {activeConfig ? capitalise(activeConfig.state) : 'No manifest'}
            </span>
            {readiness && (
              <span className={`chip ${readiness.ready ? 'chip-success' : 'chip-warn'}`}>
                {readiness.ready ? 'Go-live ready' : 'Not ready'}
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
            {product.brand} · {product.alloyFamily} · {product.form.replace(/_/g, ' ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="tabular text-[12px] text-[var(--fg-subtle)]">
            {sourceCount}/{chainCount} sources mapped
          </span>
          <VersionLinks productId={product.id} version={version} />
        </div>
      </div>
      {gates.length > 0 && (
        <ul className="grid border-t border-[var(--surface-divider)] md:grid-cols-3">
          {gates.map((gate, i) => (
            <li
              key={gate.label}
              className={`flex items-center gap-2.5 px-[18px] py-3 text-[13px] ${
                i > 0 ? 'border-[var(--surface-divider)] max-md:border-t md:border-l' : ''
              }`}
            >
              {gate.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success-fg)]" />
              ) : (
                <CircleDashed className="h-4 w-4 shrink-0 text-[var(--status-warn-fg)]" />
              )}
              <span className="min-w-0 text-[var(--fg-default)]">{gate.label}</span>
              <span className={`chip ml-auto ${gate.ok ? 'chip-success' : 'chip-warn'}`}>
                {gate.ok ? 'Done' : 'Open'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function VersionLinks({ productId, version }: { productId: number; version: string }) {
  return (
    <nav className="seg" aria-label="Passport version">
      {DPP_VERSIONS.map((v) => (
        <Link
          key={v}
          href={`/console/onboarding?product=${productId}&version=${v}`}
          className="seg-item tabular"
          aria-current={v === version ? 'page' : undefined}
        >
          v{v}
        </Link>
      ))}
    </nav>
  )
}

function RoutePanel({
  product,
  detail,
  version,
}: {
  product: ProductSummary
  detail: ProductDetail
  version: string
}) {
  return (
    <section className="panel">
      <SectionHead
        step={2}
        title="Value-chain route"
        sub={`${detail.chain.length} configured steps`}
        aside={
          <span className="font-mono text-[12px] text-[var(--fg-subtle)]">
            {product.slug} · v{version}
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-[56px] text-right">#</th>
              <th>Step</th>
              <th className="w-[140px]">Tier</th>
            </tr>
          </thead>
          <tbody>
            {detail.chain.map((step) => (
              <tr key={step.stepId}>
                <td className="tabular text-right text-[var(--fg-subtle)]">{step.ordinal}</td>
                <td className="max-w-0">
                  <span className="block truncate font-medium text-[var(--fg-default)]">
                    {step.name}
                  </span>
                  {step.description && (
                    <span
                      className="block truncate text-[12px] text-[var(--fg-subtle)]"
                      title={step.description}
                    >
                      {step.description}
                    </span>
                  )}
                </td>
                <td>
                  <span className={`chip ${step.tier === 'verification' ? 'chip-info' : 'chip-neutral'}`}>
                    {capitalise(step.tier)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ManifestPanel({
  product,
  manifest,
  version,
}: {
  product: ProductSummary
  manifest: ProductManifest
  version: string
}) {
  const config = manifest.config
  const locked = config?.state === 'locked'
  const totalAttrs = manifest.stepsWithAttrs.reduce((sum, step) => sum + step.attributes.length, 0)
  const mandatoryAttrs = manifest.stepsWithAttrs.reduce(
    (sum, step) => sum + step.attributes.filter((attr) => attr.necessity === 'mandatory').length,
    0,
  )
  const selectedAttrs = config ? countSelections(config.selections) : totalAttrs

  return (
    <form action={saveManifestAction} className="panel">
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="version" value={version} />
      <SectionHead
        step={3}
        title="Passport manifest"
        sub={`${selectedAttrs}/${totalAttrs} attributes selected · ${mandatoryAttrs} mandatory · versions in scope ${manifest.versionsInScope.join(' + ')}`}
        aside={
          locked ? (
            <span className="flex items-center gap-2 text-[12px] text-[var(--fg-subtle)]">
              <span className="chip chip-success">Locked</span>
              {config?.lockedBy ? <span className="truncate">by {config.lockedBy}</span> : null}
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <button type="submit" className="btn-ghost !h-[30px] !px-3 !text-[12px]">
                Save draft
              </button>
              <button
                type="submit"
                formAction={saveAndLockManifestAction}
                className="btn-primary !h-[30px] !px-3 !text-[12px]"
              >
                <Lock className="h-3.5 w-3.5" />
                Save and lock
              </button>
            </span>
          )
        }
      />
      <div className="divide-y divide-[var(--surface-divider)]">
        {manifest.stepsWithAttrs.map((step) => (
          <ManifestStepRows
            key={step.stepId}
            step={step}
            selections={config?.selections}
            disabled={locked}
          />
        ))}
      </div>
    </form>
  )
}

function ManifestStepRows({
  step,
  selections,
  disabled,
}: {
  step: ManifestStep
  selections?: Record<string, number[]>
  disabled: boolean
}) {
  const selected = new Set(
    selections?.[String(step.stepId)] ?? step.attributes.map((attr) => attr.id),
  )
  const selectedCount = step.attributes.filter((a) => selected.has(a.id)).length
  const mandatoryCount = step.attributes.filter((a) => a.necessity === 'mandatory').length
  return (
    <details className="group">
      <summary className="grid cursor-pointer list-none grid-cols-[16px_28px_minmax(0,1fr)_auto_auto] items-center gap-3 px-[18px] py-2.5 hover:bg-[var(--surface-hover)] [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3.5 w-3.5 text-[var(--fg-subtle)] transition-transform group-open:rotate-90" />
        <span className="tabular text-right text-[12px] text-[var(--fg-subtle)]">{step.ordinal}</span>
        <span className="min-w-0 truncate text-[13px] font-medium text-[var(--fg-default)]">
          {step.name}
        </span>
        <span className="tabular whitespace-nowrap text-[12px] text-[var(--fg-subtle)]">
          {selectedCount}/{step.attributes.length} selected
          <span className="max-sm:hidden"> · {mandatoryCount} mandatory</span>
        </span>
        <span className="chip chip-neutral max-sm:hidden">{capitalise(step.tier)}</span>
      </summary>
      <div className="border-t border-[var(--surface-divider)] bg-[var(--surface-recessed)]">
        {step.attributes.map((attr) => (
          <label
            key={attr.id}
            className="grid cursor-pointer grid-cols-[16px_28px_minmax(0,1fr)_110px_80px] items-center max-sm:grid-cols-[20px_minmax(0,1fr)_auto] gap-3 border-b border-[var(--surface-divider)] px-[18px] py-2 text-[13px] last:border-b-0 hover:bg-[var(--surface-hover)]"
          >
            <span className="max-sm:hidden" />
            <input
              type="checkbox"
              name={`attr:${step.stepId}`}
              value={attr.id}
              defaultChecked={selected.has(attr.id)}
              disabled={disabled}
              className="h-4 w-4 justify-self-end accent-[var(--color-accent)]"
            />
            <span className="min-w-0">
              <span className="block truncate text-[var(--fg-default)]">{attr.label}</span>
              <span className="block truncate font-mono text-[11px] text-[var(--fg-subtle)]">
                {attr.attributePath}
              </span>
            </span>
            <span>
              <span className={`chip ${attr.necessity === 'mandatory' ? 'chip-info' : 'chip-neutral'}`}>
                {capitalise(attr.necessity)}
              </span>
            </span>
            <span className="tabular whitespace-nowrap text-[12px] text-[var(--fg-subtle)] max-sm:hidden">
              v{attr.version}
              {attr.newAtThisVersion ? ' · new' : ''}
            </span>
          </label>
        ))}
      </div>
    </details>
  )
}

const SOURCE_COLS =
  'grid-cols-[16px_minmax(0,1.5fr)_96px_minmax(0,1.3fr)_110px_112px_72px]'

function SourcesPanel({
  detail,
  readiness,
  version,
}: {
  detail: ProductDetail
  readiness: ProductReadiness
  version: string
}) {
  const sourcesByStep = new Map(detail.dataSources.map((source) => [source.stepId, source]))
  return (
    <section className="panel">
      <SectionHead
        step={4}
        title="Source connectors and permissions"
        sub={`${detail.dataSources.length}/${detail.chain.length} sources mapped · expand a step to edit its source`}
        aside={
          <form action={applyDefaultSourcesAction}>
            <input type="hidden" name="productId" value={detail.product.id} />
            <input type="hidden" name="version" value={version} />
            {detail.chain.map((step) => (
              <input key={step.stepId} type="hidden" name={`step:${step.stepId}`} value={step.slug} />
            ))}
            <button type="submit" className="btn-ghost !h-[30px] !px-3 !text-[12px]">
              <Plug className="h-3.5 w-3.5" />
              Apply default source map
            </button>
          </form>
        }
      />
      <div className="overflow-x-auto">
        <div className="min-w-[760px]">
          <div
            className={`grid ${SOURCE_COLS} h-9 items-center gap-3 border-b border-[var(--surface-border)] bg-[var(--surface-recessed)] px-[18px] text-[12px] font-medium text-[var(--fg-subtle)]`}
          >
            <span />
            <span>Step</span>
            <span>Origin</span>
            <span>Supplier</span>
            <span>Connector</span>
            <span>Permission</span>
            <span>Sync</span>
          </div>
          <div className="divide-y divide-[var(--surface-divider)]">
            {detail.chain.map((step) => {
              const source = sourcesByStep.get(step.stepId)
              const status = readiness.stepStatus.find((s) => s.stepId === step.stepId)
              return (
                <SourceRow
                  key={step.stepId}
                  productId={detail.product.id}
                  version={version}
                  step={step}
                  source={source}
                  permissionState={status?.permissionState ?? null}
                />
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

function SourceRow({
  productId,
  version,
  step,
  source,
  permissionState,
}: {
  productId: number
  version: string
  step: ProductDetail['chain'][number]
  source?: DataSource
  permissionState: DataSource['permissionState'] | null
}) {
  const fieldId = `src-${step.stepId}`
  return (
    <details className="group">
      <summary
        className={`grid ${SOURCE_COLS} min-h-[48px] cursor-pointer list-none items-center gap-3 px-[18px] py-2 text-[13px] hover:bg-[var(--surface-hover)] [&::-webkit-details-marker]:hidden`}
      >
        <ChevronRight className="h-3.5 w-3.5 text-[var(--fg-subtle)] transition-transform group-open:rotate-90" />
        <span className="min-w-0">
          <span className="block truncate font-medium text-[var(--fg-default)]">{step.name}</span>
          <span className="block truncate font-mono text-[11px] text-[var(--fg-subtle)]">{step.slug}</span>
        </span>
        <span className="text-[var(--fg-muted)]">
          {source ? (source.origin === 'third_party' ? 'Third party' : 'Internal') : '—'}
        </span>
        <span className="min-w-0 truncate text-[var(--fg-muted)]" title={source?.supplierName ?? undefined}>
          {source?.supplierName ?? <span className="text-[var(--fg-subtle)]">Not mapped</span>}
        </span>
        <span className="truncate text-[var(--fg-muted)]">
          {source?.connectorKind ? connectorLabel(source.connectorKind) : '—'}
        </span>
        <span>
          <span className={`chip ${permissionChip(permissionState)}`}>
            {permissionLabel(permissionState)}
          </span>
        </span>
        <span className="text-[12px] text-[var(--fg-subtle)]">
          {source?.lastSyncStatus ? capitalise(source.lastSyncStatus) : 'Not run'}
        </span>
      </summary>
      <div className="border-t border-[var(--surface-divider)] bg-[var(--surface-recessed)] px-[18px] py-4 pl-[46px]">
        <form action={upsertSourceAction}>
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="processStepId" value={step.stepId} />
          <input type="hidden" name="version" value={version} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[140px_1fr_1.2fr_150px_1fr_auto] xl:items-end">
            <Field label="Origin" htmlFor={`${fieldId}-origin`}>
              <select
                id={`${fieldId}-origin`}
                name="origin"
                defaultValue={source?.origin ?? defaultSourceForStep(step.slug).origin}
                className={inputClass}
              >
                <option value="internal">Internal</option>
                <option value="third_party">Third party</option>
              </select>
            </Field>
            <Field label="Supplier" htmlFor={`${fieldId}-supplier`}>
              <input
                id={`${fieldId}-supplier`}
                name="supplierName"
                defaultValue={source?.supplierName ?? ''}
                placeholder="e.g. Chanderiya smelter"
                className={inputClass}
              />
            </Field>
            <Field label="Supplier DID" htmlFor={`${fieldId}-did`}>
              <input
                id={`${fieldId}-did`}
                name="supplierDid"
                defaultValue={source?.supplierDid ?? ''}
                placeholder="did:web:…"
                className={`${inputClass} font-mono text-[12px]`}
              />
            </Field>
            <Field label="Connector" htmlFor={`${fieldId}-connector`}>
              <select
                id={`${fieldId}-connector`}
                name="connectorKind"
                defaultValue={source?.connectorKind ?? ''}
                className={inputClass}
              >
                <option value="">Select…</option>
                <option value="http_pull">HTTP pull</option>
                <option value="api_push">API push</option>
                <option value="sftp">SFTP</option>
                <option value="manual_csv">Manual CSV</option>
                <option value="vc_registry">VC registry</option>
              </select>
            </Field>
            <Field label="Dataset" htmlFor={`${fieldId}-dataset`}>
              <input
                id={`${fieldId}-dataset`}
                name="connector_dataset"
                defaultValue={String(source?.connectorConfig.dataset ?? '')}
                placeholder="Dataset key"
                className={inputClass}
              />
            </Field>
            <button type="submit" className="btn-primary">
              Save source
            </button>
          </div>
        </form>
        {source?.origin === 'third_party' && (
          <form
            action={transitionPermissionAction}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--surface-divider)] pt-3"
          >
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="sourceId" value={source.id} />
            <input type="hidden" name="version" value={version} />
            <span className="mr-1 text-[12px] text-[var(--fg-subtle)]">Third-party permission</span>
            <MiniButton name="state" value="requested">
              Request
            </MiniButton>
            <MiniButton name="state" value="granted">
              Grant
            </MiniButton>
            <MiniButton name="state" value="denied">
              Deny
            </MiniButton>
          </form>
        )}
      </div>
    </details>
  )
}

function SectionHead({
  step,
  title,
  sub,
  aside,
}: {
  step: number
  title: string
  sub?: string
  aside?: React.ReactNode
}) {
  return (
    <header className="panel-head !items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="tabular mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--surface-recessed)] text-[11px] font-semibold text-[var(--fg-muted)] ring-1 ring-[var(--surface-border)]">
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="panel-title">{title}</h2>
          {sub ? <p className="panel-sub">{sub}</p> : null}
        </div>
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </header>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[12px] font-medium text-[var(--fg-muted)]">
        {label}
      </label>
      {children}
    </div>
  )
}

function EmptyPortfolio() {
  return (
    <section className="panel px-8 py-12 text-center">
      <Package className="mx-auto h-6 w-6 text-[var(--fg-faint)]" />
      <h2 className="mt-3 text-[15px] font-semibold text-[var(--fg-default)]">
        No zinc or lead products seeded
      </h2>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">
        Seed the HZL portfolio before starting grade, manifest and source setup.
      </p>
      <form action={seedAction} className="mt-5">
        <button type="submit" className="btn-primary">
          <RefreshCw className="h-3.5 w-3.5" />
          Seed portfolio
        </button>
      </form>
    </section>
  )
}

function UnavailablePanel() {
  return (
    <section className="panel px-8 py-12 text-center">
      <Database className="mx-auto h-6 w-6 text-[var(--fg-faint)]" />
      <h1 className="mt-3 text-[15px] font-semibold text-[var(--fg-default)]">
        Product configuration API unavailable
      </h1>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">
        Start the API and use a tenant-admin session to access product setup.
      </p>
    </section>
  )
}

function MiniButton({
  children,
  name,
  value,
}: {
  children: React.ReactNode
  name: string
  value: string
}) {
  return (
    <button type="submit" name={name} value={value} className="btn-ghost !h-[28px] !px-2.5 !text-[12px]">
      {children}
    </button>
  )
}

const inputClass =
  'h-[34px] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-2.5 text-[13px] text-[var(--fg-default)] placeholder:text-[var(--fg-faint)] outline-none transition-[border-color,box-shadow] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]'

function capitalise(s: string): string {
  const t = s.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function connectorLabel(kind: string): string {
  const map: Record<string, string> = {
    http_pull: 'HTTP pull',
    api_push: 'API push',
    sftp: 'SFTP',
    manual_csv: 'Manual CSV',
    vc_registry: 'VC registry',
  }
  return map[kind] ?? kind
}

function permissionChip(state: DataSource['permissionState'] | null): string {
  if (state === 'granted') return 'chip-success'
  if (state === 'denied') return 'chip-danger'
  if (state === 'requested') return 'chip-warn'
  return 'chip-neutral'
}

function permissionLabel(state: DataSource['permissionState'] | null): string {
  if (!state) return 'Missing'
  if (state === 'not_requested') return 'Not requested'
  return capitalise(state)
}

function selectedProductId(
  raw: Search['product'],
  portfolio: ProductPortfolio,
): number | undefined {
  const value = numberValue(Array.isArray(raw) ? raw[0] : raw)
  if (value && portfolio.products.some((product) => product.id === value)) return value
  return portfolio.products[0]?.id
}

function selectedVersion(raw: Search['version']): string {
  const value = stringValue(Array.isArray(raw) ? raw[0] : raw)
  return DPP_VERSIONS.includes(value as (typeof DPP_VERSIONS)[number]) ? value : '1.0'
}

function selectionsFromForm(formData: FormData): Record<string, number[]> {
  const selections: Record<string, number[]> = {}
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('attr:')) continue
    const stepId = key.slice('attr:'.length)
    const attrId = numberValue(value)
    if (!stepId || !attrId) continue
    selections[stepId] = [...(selections[stepId] ?? []), attrId]
  }
  return selections
}

function countSelections(selections: Record<string, number[]>): number {
  return Object.values(selections).reduce((sum, attrs) => sum + attrs.length, 0)
}

function defaultSourceForStep(slug: string): Omit<DataSourceInput, 'process_step_id'> {
  switch (slug) {
    case 'mining':
      return {
        origin: 'internal',
        supplier_name: 'Rampura Agucha Mine',
        supplier_did: 'did:web:passport.hzlindia.com:BPNSHZSRAM00019F',
        connector_kind: 'http_pull',
        connector_config: { dataset: 'concentrate-origin-and-mine-ufi' },
      }
    case 'beneficiation':
    case 'refining':
      return {
        origin: 'internal',
        supplier_name: 'HZL Beneficiation & Concentrator',
        supplier_did: 'did:web:passport.hzlindia.com:BPNLHZL0000001QX',
        connector_kind: 'api_push',
        connector_config: { dataset: 'concentrator-energy-and-recovery' },
      }
    case 'roasting':
    case 'anode_production':
      return {
        origin: 'internal',
        supplier_name: 'HZL Roaster Plant',
        supplier_did: 'did:web:passport.hzlindia.com:BPNSHZSCHA00012N',
        connector_kind: 'api_push',
        connector_config: { dataset: 'roaster-so2-and-thermal-balance' },
      }
    case 'smelting':
      return {
        origin: 'internal',
        supplier_name: 'Chanderiya Lead-Zinc Smelter',
        supplier_did: 'did:web:passport.hzlindia.com:BPNSHZSCHA00012N',
        connector_kind: 'api_push',
        connector_config: { dataset: 'electrowinning-energy-and-cbam' },
      }
    case 'casting':
      return {
        origin: 'internal',
        supplier_name: 'HZL Casthouse',
        supplier_did: 'did:web:passport.hzlindia.com:BPNSHZSCHA00012N',
        connector_kind: 'api_push',
        connector_config: { dataset: 'cast-chemistry-weight-and-grade' },
      }
    case 'verification':
      return {
        origin: 'third_party',
        supplier_name: 'DNV Business Assurance',
        supplier_did: 'did:web:dnv.com:cfp',
        connector_kind: 'vc_registry',
        connector_config: { dataset: 'verified-claims' },
      }
    case 'semis':
      return {
        origin: 'third_party',
        supplier_name: 'Galvanising / die-casting partner',
        connector_kind: 'api_push',
        connector_config: { dataset: 'semis-fabrication' },
      }
    case 'customer':
      return {
        origin: 'internal',
        supplier_name: 'HZL Commercial Operations',
        supplier_did: 'did:web:passport.hzlindia.com:BPNLHZL0000001QX',
        connector_kind: 'api_push',
        connector_config: { dataset: 'customer-delivery-and-gs1-digital-link' },
      }
    default:
      return {
        origin: 'internal',
        supplier_name: 'Hindustan Zinc Limited',
        supplier_did: 'did:web:passport.hzlindia.com:BPNLHZL0000001QX',
        connector_kind: 'api_push',
        connector_config: { dataset: slug },
      }
  }
}

function blankToNull(value: FormDataEntryValue | null): string | null {
  const str = stringValue(value).trim()
  return str ? str : null
}

function stringValue(value: FormDataEntryValue | string | string[] | null | undefined): string {
  if (Array.isArray(value)) return stringValue(value[0])
  return typeof value === 'string' ? value : ''
}

function numberValue(
  value: FormDataEntryValue | string | number | null | undefined,
): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const parsed = Number(stringValue(value))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function sourceOrigin(value: FormDataEntryValue | null): DataSource['origin'] {
  return stringValue(value) === 'third_party' ? 'third_party' : 'internal'
}

function permissionState(value: FormDataEntryValue | null): 'requested' | 'granted' | 'denied' {
  const state = stringValue(value)
  return state === 'granted' || state === 'denied' ? state : 'requested'
}
