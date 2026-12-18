import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowUpRight, History } from 'lucide-react'
import { EmptyState, TBody, TD, TH, THead, TR, Table, TableCard } from '@/components/ui'
import { CopilotExperience } from '@/components/copilot/copilot-experience'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { listProducts } from '@/server/services/products'
import { copilotUsage, listCopilotRuns } from '@/server/services/copilot'
import { pick } from '@/lib/i18n-text'
import { APP_TIME_ZONE } from '@/lib/datetime'

export default async function CopilotPage({ searchParams }: { searchParams: Promise<{ productId?: string }> }) {
  const ctx = await requireTenant()
  if (!can(ctx, 'compliance.view')) redirect('/console')
  const [t, locale, sp] = await Promise.all([getTranslations('copilot'), getLocale(), searchParams])
  const [allProducts, usage, allRuns] = await Promise.all([
    listProducts(ctx.tenantId),
    copilotUsage(ctx.tenantId),
    listCopilotRuns(ctx.tenantId),
  ])
  // Product-scoped holders only see (and can only run) the products their grant covers.
  const inScope = (productId: string) => can(ctx, 'compliance.view', { type: 'product', id: productId })
  const products = allProducts.filter((p) => inScope(p.id))
  const runs = allRuns.filter((r) => inScope(r.productId))

  const lastScores: Record<string, number> = {}
  for (const r of runs) if (r.score !== null && !(r.productId in lastScores)) lastScores[r.productId] = r.score

  const fmt = new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="grid gap-8">
      <CopilotExperience
        products={products
          .filter((p) => p.status === 'active')
          .map((p) => ({
            id: p.id,
            name: p.name,
            nameZh: p.nameZh,
            gradeEn: p.gradeEn,
            gradeGb: p.gradeGb,
            cnCode: p.cnCode,
            route: p.route,
            form: p.form,
          }))}
        usage={usage}
        lastScores={lastScores}
        initialProductId={typeof sp.productId === 'string' ? sp.productId : null}
      />

      <TableCard title={t('history.title')} description={t('history.description')}>
        {runs.length === 0 ? (
          <EmptyState icon={History} title={t('history.empty')} description={t('history.emptyHint')} />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>{t('history.product')}</TH>
                <TH numeric>{t('history.score')}</TH>
                <TH>{t('history.date')}</TH>
                <TH>
                  <span className="sr-only">{t('history.open')}</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {runs.map((r) => (
                <TR key={r.id}>
                  <TD className="text-fg">{pick(locale, r.productName, r.productNameZh)}</TD>
                  <TD numeric className="font-medium">
                    {r.score ?? '—'}
                    <span className="text-subtle">/100</span>
                  </TD>
                  <TD className="text-muted tabular-nums">{fmt.format(r.createdAt)}</TD>
                  <TD className="text-right">
                    <Link
                      href={`/console/cbam/copilot/report/${r.id}`}
                      className="inline-flex items-center gap-1 text-caption font-medium text-accent hover:underline"
                    >
                      {t('history.open')}
                      <ArrowUpRight aria-hidden className="size-3.5" />
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </TableCard>
    </div>
  )
}
