import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Lock } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/ui'
import { ROUTE_LABELS } from '@/domain/process-templates'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getProcessEditorData } from '@/server/services/process'
import { createTaskAction } from '@/app/console/tasks/actions'
import { loadRequestSheetData } from '@/app/console/tasks/_lib/loaders'
import { ProcessEditor, type StepVM } from './_components/process-editor'

export async function generateMetadata() {
  const t = await getTranslations('process')
  return { title: t('title') }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ProcessMapPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const t = await getTranslations('process')
  const locale = await getLocale()

  const data = await getProcessEditorData(ctx.tenantId, id)
  if (!data) notFound()
  const { product } = data
  const productName = pick(locale, product.name, product.nameZh)
  const back = { href: `/console/products/${product.id}`, label: productName }

  if (!can(ctx, 'process.edit', { type: 'product', id: product.id })) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader back={back} eyebrow={t('eyebrow')} title={t('title')} />
        <div className="card-surface p-10">
          <EmptyState icon={Lock} title={t('forbidden.title')} description={t('forbidden.description')} />
        </div>
      </div>
    )
  }

  const canAssign = can(ctx, 'task.assign', { type: 'product', id: product.id })
  const requestData = canAssign ? await loadRequestSheetData(ctx.tenantId, [product.id]) : null
  const routeLabel = locale === 'zh-CN' ? ROUTE_LABELS[product.route].zh : ROUTE_LABELS[product.route].en

  const steps: StepVM[] = data.steps.map((s) => ({
    id: s.step.id,
    key: s.step.key,
    name: s.step.name,
    nameZh: s.step.nameZh,
    siteId: s.step.siteId,
    siteName: s.siteName,
    siteNameZh: s.siteNameZh,
    cadence: (['per_heat', 'monthly', 'annual', 'once'].includes(s.step.cadence)
      ? s.step.cadence
      : 'per_heat') as StepVM['cadence'],
    attributeKeys: s.step.attributeKeys,
    owner: s.owner,
    filled: s.filled,
    total: s.total,
  }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={back}
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description', { product: productName, route: routeLabel, ds: product.defaultDataSet })}
      />
      <ProcessEditor
        product={{
          id: product.id,
          name: product.name,
          nameZh: product.nameZh,
          route: product.route,
          routeLabel,
          dataSet: product.defaultDataSet,
        }}
        map={data.map ? { id: data.map.id, version: data.map.version, status: data.map.status } : null}
        steps={steps}
        sites={data.sites}
        parties={data.parties.map((p) => ({
          id: p.id,
          name: p.name,
          nameZh: p.nameZh,
          kind: p.kind,
          ownerKind: p.ownerKind,
        }))}
        users={data.users.map((u) => ({ id: u.id, name: u.name, email: u.email }))}
        latestHeat={data.latestHeat}
        requestData={requestData}
        createTask={createTaskAction}
      />
    </div>
  )
}
