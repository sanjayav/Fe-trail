import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Users } from 'lucide-react'
import { ButtonLink, PageHeader, Tabs } from '@/components/ui'
import { PERMISSIONS, type Permission } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import {
  canDecideRequest,
  countOpenReviews,
  isExpired,
  latestPublishedPassport,
  listAccessRequests,
} from '@/server/services/access'
import { listMembers } from '@/server/services/team'
import { PERMISSION_GROUPS } from '@/app/console/team/_components/role-matrix'
import { buildPickerData, makeScopeLabeler } from '@/app/console/team/_components/team-data'
import enTeam from '@messages/en/team.json'
import zhTeam from '@messages/zh-CN/team.json'
import { AccessMap } from './_components/access-map'
import { ExplainPanel } from './_components/explain-panel'
import { FieldsTab } from './_components/fields-tab'
import { buildAccessMap } from './_components/map-data'
import { OverviewTab } from './_components/overview'
import { RequestAccessSheet } from './_components/request-access-sheet'
import { RequestsTab } from './_components/requests-tab'
import { ReviewsTab } from './_components/reviews-tab'
import type { ExplainObjects, ExplainPeople, PermissionOption } from './_components/types'

const ALL_TABS = ['overview', 'map', 'explain', 'requests', 'reviews', 'fields'] as const
type Tab = (typeof ALL_TABS)[number]

type Search = Promise<{ tab?: string; review?: string; view?: string; user?: string; perm?: string }>

function flatten(tree: Record<string, Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [ns, leaves] of Object.entries(tree)) for (const [k, v] of Object.entries(leaves)) out[`${ns}.${k}`] = v
  return out
}
const EN_PERMS = flatten(enTeam.permissions)
const ZH_PERMS = flatten(zhTeam.permissions)

export default async function AccessStudioPage({ searchParams }: { searchParams: Search }) {
  const ctx = await requireTenant()
  const sp = await searchParams

  // Governance (team.manage org-wide) may act; oversight (audit.read org-wide) may look.
  // Everyone else gets their own view: explain their own access, request more, see the data tiers.
  const governs = can(ctx, 'team.manage', { type: 'org' })
  const oversees = governs || can(ctx, 'audit.read', { type: 'org' })
  const tabs: readonly Tab[] = oversees ? ALL_TABS : ['explain', 'requests', 'fields']
  const tab: Tab = (tabs as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as Tab) : tabs[0]!

  const locale = await getLocale()
  const [t, tt, format, members, picker, requests, openReviews] = await Promise.all([
    getTranslations('access'),
    getTranslations('team'),
    getFormatter(),
    listMembers(ctx.tenantId),
    buildPickerData(ctx, locale),
    listAccessRequests(ctx.tenantId),
    countOpenReviews(ctx.tenantId),
  ])
  const label = await makeScopeLabeler(picker.raw, locale)
  const now = new Date()

  const decidable = new Set(
    requests.filter((r) => r.status === 'pending' && canDecideRequest(ctx, picker.raw, r)).map((r) => r.id),
  )
  const visibleRequests = oversees
    ? requests
    : requests.filter((r) => r.requesterUserId === ctx.userId || decidable.has(r.id))
  const pendingVisible = visibleRequests.filter((r) => r.status === 'pending')
  const partyName = new Map(picker.raw.parties.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))
  const activeGrantCount = members
    .filter((m) => m.status === 'active')
    .reduce((n, m) => n + m.assignments.filter((a) => !isExpired(a, now)).length, 0)

  const tabLabel: Record<Tab, { label: string; count?: number }> = {
    overview: { label: t('tabs.overview') },
    map: { label: t('tabs.map') },
    explain: { label: t('tabs.explain') },
    requests: { label: t('tabs.requests'), count: pendingVisible.length || undefined },
    reviews: { label: t('tabs.reviews'), count: openReviews || undefined },
    fields: { label: t('tabs.fields') },
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={oversees ? t('description') : t('descriptionSelf')}
        actions={
          <>
            <ButtonLink href="/console/team" variant="ghost">
              <Users aria-hidden />
              {tt('title')}
            </ButtonLink>
            <RequestAccessSheet roles={picker.roles} options={picker.options} />
          </>
        }
      />

      <Tabs
        label={t('title')}
        items={tabs.map((k) => ({
          href: k === tabs[0] ? '/console/access' : `/console/access?tab=${k}`,
          label: tabLabel[k].label,
          count: tabLabel[k].count,
          active: tab === k,
        }))}
      />

      {tab === 'overview' && (
        <OverviewTab
          members={members}
          label={label}
          pendingRequests={pendingVisible}
          openReviews={openReviews}
          governs={governs}
        />
      )}

      {tab === 'map' && (
        <AccessMap
          data={buildAccessMap({
            members,
            options: picker.raw,
            label,
            locale,
            formatDate: (d) => format.dateTime(d, { dateStyle: 'medium' }),
            now,
          })}
        />
      )}

      {tab === 'explain' && (
        <ExplainPanel
          {...explainProps({ ctxUserId: ctx.userId, oversees, members, picker, partyName, locale, sp, tt })}
          roles={picker.roles}
          options={picker.options}
        />
      )}

      {tab === 'requests' && (
        <RequestsTab
          viewerId={ctx.userId}
          requests={visibleRequests}
          decidable={decidable}
          label={label}
          view={sp.view === 'history' ? 'history' : 'pending'}
          partyName={partyName}
          roles={picker.roles}
          options={picker.options}
        />
      )}

      {tab === 'reviews' && (
        <ReviewsTab
          tenantId={ctx.tenantId}
          reviewId={sp.review ?? null}
          label={label}
          governs={governs}
          activeGrants={activeGrantCount}
        />
      )}

      {tab === 'fields' && <FieldsTab previewUpi={(await latestPublishedPassport(ctx.tenantId))?.upi ?? null} />}
    </div>
  )
}

function explainProps({
  ctxUserId,
  oversees,
  members,
  picker,
  partyName,
  locale,
  sp,
  tt,
}: {
  ctxUserId: string
  oversees: boolean
  members: Awaited<ReturnType<typeof listMembers>>
  picker: Awaited<ReturnType<typeof buildPickerData>>
  partyName: Map<string, string>
  locale: string
  sp: Awaited<Search>
  tt: Awaited<ReturnType<typeof getTranslations<'team'>>>
}) {
  const zh = locale === 'zh-CN'
  const people: ExplainPeople[] = members
    .filter((m) => m.status === 'active' && (oversees || m.userId === ctxUserId))
    .map((m) => ({
      userId: m.userId,
      name: m.name,
      kind: m.kind,
      partyLabel: m.partyId ? (partyName.get(m.partyId) ?? null) : null,
    }))
  const permissions: PermissionOption[] = PERMISSION_GROUPS.flatMap((g) =>
    g.perms.map((p) => ({
      key: p,
      label: (zh ? ZH_PERMS[p] : EN_PERMS[p]) ?? p,
      alt: (zh ? EN_PERMS[p] : ZH_PERMS[p]) ?? p,
      group: tt(`matrix.groups.${g.key}`),
    })),
  )
  const productName = new Map(picker.options.products.map((p) => [p.id, p.label]))
  const objects: ExplainObjects = {
    products: picker.options.products.map((p) => ({ id: p.id, label: p.label })),
    steps: picker.options.steps.map((s) => ({ id: s.id, label: s.label, group: productName.get(s.productId) })),
    passports: picker.raw.passports.map((p) => ({ id: p.id, label: p.upi, group: productName.get(p.productId) })),
    parties: picker.options.parties.map((p) => ({
      id: p.id,
      label: p.label,
      group: tt(`sides.${p.kind === 'producer' ? 'producer' : p.kind}`),
    })),
    areas: picker.options.areas.map((a) => ({ id: a.id, label: a.label })),
  }
  const userId = people.some((p) => p.userId === sp.user) ? sp.user! : ctxUserId
  const permission: Permission = (PERMISSIONS as readonly string[]).includes(sp.perm ?? '')
    ? (sp.perm as Permission)
    : 'passport.publish'
  const firstPassport = objects.passports[0]
  const firstProduct = objects.products[0]
  const initial = firstPassport
    ? { userId, permission, scopeType: 'passport' as const, scopeId: firstPassport.id }
    : firstProduct
      ? { userId, permission, scopeType: 'product' as const, scopeId: firstProduct.id }
      : { userId, permission, scopeType: 'org' as const, scopeId: null }
  return { people, permissions, objects, initial, canPickOthers: oversees && people.length > 1 }
}
