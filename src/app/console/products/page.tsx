import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { Boxes, LayoutGrid, Lock, Rows3, Sparkles, Users } from 'lucide-react'
import {
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
} from '@/components/ui'
import { ROUTE_LABELS } from '@/domain/process-templates'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { listFamilies, listProducts, type ProductListItem } from '@/server/services/products'
import { pick } from '@/lib/i18n-text'
import { ROUTES } from './_lib/catalog'
import { AvatarStack, FilterChips, ViewToggle, withParams } from './_components/bits'
import { FormIcon } from './_components/form-icon'
import { NewProductSheet } from './_components/new-product-sheet'

type SP = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireTenant()
  const [t, locale, sp] = await Promise.all([getTranslations('products'), getLocale(), searchParams])
  const [items, families] = await Promise.all([listProducts(ctx.tenantId), listFamilies(ctx.tenantId)])

  const current = { family: one(sp.family), route: one(sp.route), status: one(sp.status), view: one(sp.view) }
  const view = current.view === 'table' ? 'table' : 'grid'
  const canManage = can(ctx, 'product.manage', { type: 'org' })
  const limit = ctx.tenant.plan === 'trial' ? (ctx.tenant.limits?.products ?? null) : null
  const atLimit = limit !== null && items.length >= limit

  const filtered = items.filter(
    (p) =>
      (!current.family || p.familyId === current.family) &&
      (!current.route || p.route === current.route) &&
      (!current.status || p.status === current.status),
  )
  const statuses = [...new Set(items.map((p) => p.status))]
  const href = (patch: Record<string, string | undefined>) => withParams('/console/products', current, patch)

  const action = canManage ? (
    atLimit ? (
      <ButtonLink href="/console/upgrade" variant="secondary">
        <Sparkles className="size-4" aria-hidden />
        {t('limit.cta')}
      </ButtonLink>
    ) : (
      <NewProductSheet families={families.map((f) => ({ id: f.id, name: f.name, nameZh: f.nameZh }))} />
    )
  ) : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={action}
        meta={
          limit !== null ? (
            <span className="text-xs text-muted tabular-nums">{t('limit.usage', { used: items.length, limit })}</span>
          ) : undefined
        }
      />

      {canManage && atLimit && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-accent/20 bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div>
              <p className="text-sm font-medium text-fg">{t('limit.title', { limit })}</p>
              <p className="text-sm text-muted">{t('limit.body')}</p>
            </div>
          </div>
          <ButtonLink href="/console/upgrade" size="sm">
            {t('limit.cta')}
          </ButtonLink>
        </div>
      )}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Boxes}
            title={t('empty.title')}
            description={t('empty.body')}
            action={canManage && !atLimit ? <NewProductSheet families={[]} /> : undefined}
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2">
              {families.length > 0 && (
                <FilterChips
                  label={t('filters.family')}
                  options={[
                    { href: href({ family: undefined }), label: t('filters.all'), active: !current.family },
                    ...families.map((f) => ({
                      href: href({ family: f.id }),
                      label: pick(locale, f.name, f.nameZh),
                      active: current.family === f.id,
                      count: items.filter((p) => p.familyId === f.id).length,
                    })),
                  ]}
                />
              )}
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <FilterChips
                  label={t('filters.route')}
                  options={[
                    { href: href({ route: undefined }), label: t('filters.all'), active: !current.route },
                    ...ROUTES.filter((r) => items.some((p) => p.route === r)).map((r) => ({
                      href: href({ route: r }),
                      label: pick(locale, ROUTE_LABELS[r].en, ROUTE_LABELS[r].zh),
                      active: current.route === r,
                    })),
                  ]}
                />
                {statuses.length > 1 && (
                  <FilterChips
                    label={t('filters.status')}
                    options={[
                      { href: href({ status: undefined }), label: t('filters.all'), active: !current.status },
                      ...statuses.map((s) => ({
                        href: href({ status: s }),
                        label: t.has(`status.${s}`) ? t(`status.${s}`) : s,
                        active: current.status === s,
                      })),
                    ]}
                  />
                )}
              </div>
            </div>
            <ViewToggle
              items={[
                {
                  href: href({ view: undefined }),
                  label: t('view.grid'),
                  icon: <LayoutGrid className="size-3.5" aria-hidden />,
                  active: view === 'grid',
                },
                {
                  href: href({ view: 'table' }),
                  label: t('view.table'),
                  icon: <Rows3 className="size-3.5" aria-hidden />,
                  active: view === 'table',
                },
              ]}
            />
          </div>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={Boxes}
                title={t('empty.filteredTitle')}
                description={t('empty.filteredBody')}
                action={
                  <ButtonLink href="/console/products" variant="secondary" size="sm">
                    {t('filters.clear')}
                  </ButtonLink>
                }
              />
            </Card>
          ) : view === 'grid' ? (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => (
                <li key={p.id}>
                  <ProductCard p={p} locale={locale} t={t} />
                </li>
              ))}
            </ul>
          ) : (
            <TableCard>
              <Table>
                <THead>
                  <TR>
                    <TH>{t('table.product')}</TH>
                    <TH>{t('table.grades')}</TH>
                    <TH>{t('fields.route')}</TH>
                    <TH>{t('fields.cnCode')}</TH>
                    <TH>{t('fields.dataSet')}</TH>
                    <TH numeric>{t('table.passports')}</TH>
                    <TH>{t('table.admins')}</TH>
                    <TH numeric>{t('table.suppliers')}</TH>
                    <TH numeric>{t('table.pcf')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {filtered.map((p) => (
                    <TR key={p.id}>
                      <TD>
                        <Link
                          href={`/console/products/${p.id}`}
                          className="flex items-center gap-3 font-medium text-fg hover:text-accent"
                        >
                          <FormIcon form={p.form} className="size-7 text-subtle" />
                          <span className="min-w-0">
                            <span className="block truncate">{pick(locale, p.name, p.nameZh)}</span>
                            <span className="block text-xs font-normal text-muted">{t(`forms.${p.form}`)}</span>
                          </span>
                        </Link>
                      </TD>
                      <TD>
                        <span className="font-mono text-[13px]">
                          {p.gradeEn}
                          {p.gradeGb ? <span className="text-muted"> / {p.gradeGb}</span> : null}
                        </span>
                      </TD>
                      <TD>
                        <Badge>{pick(locale, ROUTE_LABELS[p.route].en, ROUTE_LABELS[p.route].zh)}</Badge>
                      </TD>
                      <TD>{p.cnCode ? <Mono>{p.cnCode}</Mono> : <span className="text-subtle">—</span>}</TD>
                      <TD>
                        <Badge tone="accent">{t('dataSet.badge', { v: p.defaultDataSet })}</Badge>
                      </TD>
                      <TD numeric>
                        {p.passportsPublished}/{p.passportsTotal}
                      </TD>
                      <TD>
                        <AvatarStack people={p.admins} empty={<span className="text-xs text-subtle">—</span>} />
                      </TD>
                      <TD numeric>{p.supplierCount}</TD>
                      <TD numeric>{p.referencePcf != null ? p.referencePcf.toFixed(2) : '—'}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableCard>
          )}
        </>
      )}
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'products'>>>

function ProductCard({ p, locale, t }: { p: ProductListItem; locale: string; t: T }) {
  const name = pick(locale, p.name, p.nameZh)
  const altName = locale === 'zh-CN' ? p.name : p.nameZh
  return (
    <Link
      href={`/console/products/${p.id}`}
      className="group hover:border-border-strong flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-xs transition-[border-color,box-shadow] duration-200 hover:shadow-md focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
    >
      <div className="relative flex items-center justify-between gap-4 border-b border-border bg-surface-2 px-5 py-4">
        <FormIcon
          form={p.form}
          title={t(`forms.${p.form}`)}
          className="size-14 text-muted transition-colors duration-200 group-hover:text-accent"
        />
        <div className="flex flex-col items-end gap-1.5">
          <Badge>{pick(locale, ROUTE_LABELS[p.route].en, ROUTE_LABELS[p.route].zh)}</Badge>
          <Badge tone="accent">{t('dataSet.badge', { v: p.defaultDataSet })}</Badge>
          {p.status !== 'active' && <StatusBadge status={p.status} />}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-5 py-4">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-medium text-fg">{name}</h3>
          {altName && altName !== name ? <p className="truncate text-xs text-muted">{altName}</p> : null}
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-sm text-fg">
            {p.gradeEn}
            {p.gradeGb ? <span className="text-muted"> / {p.gradeGb}</span> : null}
          </p>
          {p.cnCode ? (
            <span className="text-xs text-muted">
              CN <span className="font-mono text-fg tabular-nums">{p.cnCode}</span>
            </span>
          ) : null}
        </div>
        <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs">
          <div>
            <dt className="text-subtle">{t('card.passports')}</dt>
            <dd className="mt-0.5 text-sm font-medium text-fg tabular-nums">
              {p.passportsPublished}
              <span className="text-muted">/{p.passportsTotal}</span>
            </dd>
          </div>
          <div>
            <dt className="text-subtle">{t('card.suppliers')}</dt>
            <dd className="mt-0.5 flex items-center gap-1 text-sm font-medium text-fg tabular-nums">
              <Users className="size-3.5 text-subtle" aria-hidden />
              {p.supplierCount}
            </dd>
          </div>
          <div>
            <dt className="text-subtle">{t('card.pcf')}</dt>
            <dd className="mt-0.5 text-sm font-medium text-fg tabular-nums">
              {p.referencePcf != null ? p.referencePcf.toFixed(2) : '—'}
              {p.referencePcf != null && <span className="ml-1 text-[11px] font-normal text-muted">t CO₂e/t</span>}
            </dd>
          </div>
        </dl>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-subtle">{t('card.admins')}</span>
          <AvatarStack people={p.admins} empty={<span className="text-xs text-subtle">{t('card.noAdmin')}</span>} />
        </div>
      </div>
    </Link>
  )
}
