import { getLocale, getTranslations } from 'next-intl/server'
import { PageHeader } from '@/components/ui'
import { ATTRIBUTES, DATA_SETS, DATA_SET_VERSIONS, type AttrGroup } from '@/domain/datasets'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { listProductsBrief, listTraceTree, passportsByTraceUnit } from '@/server/services/passports'
import { PassportWizard, type WizardDataSet, type WizardHeat, type WizardProduct } from './wizard'

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function NewPassportPage({ searchParams }: { searchParams: Search }) {
  const ctx = await requireTenant()
  const sp = await searchParams
  const [t, locale] = await Promise.all([getTranslations('passports'), getLocale()])
  const preTraceUnit = typeof sp.traceUnit === 'string' ? sp.traceUnit : null
  const preProduct = typeof sp.product === 'string' ? sp.product : null

  const [productRows, tree, covered] = await Promise.all([
    listProductsBrief(ctx.tenantId),
    listTraceTree(ctx.tenantId),
    passportsByTraceUnit(ctx.tenantId),
  ])

  const products: WizardProduct[] = productRows
    .filter((p) => p.status !== 'archived' && can(ctx, 'passport.create', { type: 'product', id: p.id }))
    .map((p) => ({
      id: p.id,
      name: pick(locale, p.name, p.nameZh),
      gradeEn: p.gradeEn,
      gradeGb: p.gradeGb,
      standard: p.standard,
      cnCode: p.cnCode,
      form: p.form,
      route: p.route,
      defaultDataSet: p.defaultDataSet,
    }))

  const heats: WizardHeat[] = tree.map(({ heat, units, slabs }) => ({
    id: heat.id,
    code: heat.code,
    productId: heat.productId,
    producedAt: heat.producedAt ? heat.producedAt.toISOString() : null,
    quantityT: heat.quantityT,
    slabs: slabs.length,
    units: units.map((u) => ({
      id: u.id,
      code: u.code,
      kind: u.kind,
      productId: u.productId ?? heat.productId,
      quantityT: u.quantityT,
      producedAt: u.producedAt ? u.producedAt.toISOString() : null,
      passport: covered.get(u.id) ?? null,
    })),
    passport: covered.get(heat.id) ?? null,
  }))

  const dataSets: WizardDataSet[] = DATA_SET_VERSIONS.map((v) => {
    const set = DATA_SETS[v]
    const added = ATTRIBUTES.filter((a) => a.since === v)
    const addedGroups = [...new Set(added.map((a) => a.group))] as AttrGroup[]
    return {
      version: v,
      name: locale === 'zh-CN' ? set.nameZh : set.name,
      summary: locale === 'zh-CN' ? set.summaryZh : set.summary,
      total: set.attributes.length,
      mandatory: set.attributes.filter((a) => a.necessity === 'mandatory').length,
      added: added.length,
      addedGroups,
    }
  })

  // ?traceUnit= preselect → its heat and product.
  let initial: { productId: string | null; heatId: string | null; unitId: string | null } = {
    productId: preProduct && products.some((p) => p.id === preProduct) ? preProduct : null,
    heatId: null,
    unitId: null,
  }
  if (preTraceUnit) {
    for (const h of heats) {
      const unit = h.units.find((u) => u.id === preTraceUnit)
      if (unit || h.id === preTraceUnit) {
        initial = {
          productId: unit?.productId ?? h.productId ?? initial.productId,
          heatId: h.id,
          unitId: unit?.id ?? (h.units.length === 0 ? h.id : null),
        }
        break
      }
    }
  }

  return (
    <div>
      <PageHeader
        title={t('wizard.title')}
        description={t('wizard.description')}
        back={{ href: '/console/passports', label: t('title') }}
      />
      <PassportWizard products={products} heats={heats} dataSets={dataSets} initial={initial} />
    </div>
  )
}
