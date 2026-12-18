import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

import { fetchProductDetail, fetchProductManifest, listProductPortfolio } from '@/lib/product-api'
import type {
  ProductDetail,
  ProductManifest,
  ProductPortfolio,
  ProductSummary,
} from '@/lib/product-api'

import { NewPassportWizard } from './NewPassportWizard'
import type { ProductBundle } from './NewPassportWizard'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function isFeatured(p: ProductSummary): boolean {
  const featured = (p.details as Record<string, unknown>)?.featured
  return featured === true
}

function lockedVersions(p: ProductSummary): string[] {
  return p.dppConfigs.filter((c) => c.state === 'locked').map((c) => c.version)
}

export default async function NewPassportEntryPage() {
  const portfolio = await listProductPortfolio()
  const products = (portfolio?.products ?? []).filter(isFeatured)

  const bundles: ProductBundle[] = await Promise.all(
    products.map(async (p) => {
      const versions = lockedVersions(p)
      const primaryVersion = versions[0] ?? '1.0'
      const [detail, manifest, fullManifest] = await Promise.all([
        fetchProductDetail(p.id),
        versions.length > 0 ? fetchProductManifest(p.id, primaryVersion) : null,
        // v4 manifest includes everything (versionsInScope = ['1.0','1.5','2','3','4']),
        // letting us compute per-version attribute deltas client-side.
        fetchProductManifest(p.id, '4'),
      ])
      return {
        product: p,
        detail: detail as ProductDetail | null,
        manifest: manifest as ProductManifest | null,
        fullManifest: fullManifest as ProductManifest | null,
        availableVersions: versions,
      }
    }),
  )

  return (
    <div className="page">
      <Link
        href="/console/create-passport"
        className="inline-flex items-center gap-1.5 text-[13px] text-[var(--fg-subtle)] transition-colors hover:text-[var(--fg-default)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Create passport
      </Link>

      {bundles.length === 0 ? (
        <EmptyState portfolio={portfolio} />
      ) : (
        <NewPassportWizard bundles={bundles} canonicalChain={portfolio?.canonicalChain ?? []} />
      )}
    </div>
  )
}

function EmptyState({ portfolio }: { portfolio: ProductPortfolio | null }) {
  const n = portfolio?.products?.length ?? 0
  return (
    <div className="panel mx-auto mt-6 max-w-[640px] px-8 py-12 text-center">
      <h1 className="text-[16px] font-semibold text-[var(--fg-default)]">
        No products are ready for authoring
      </h1>
      <p className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-relaxed text-[var(--fg-subtle)]">
        {n} product{n === 1 ? '' : 's'} found, but none is flagged{' '}
        <code className="ident">details.featured = true</code> with a locked DPP configuration.
        Lock a product and version in Onboarding first.
      </p>
      <Link href="/console/onboarding" className="btn-ghost mt-5">
        Go to onboarding
      </Link>
    </div>
  )
}
