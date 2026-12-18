import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Activity } from 'lucide-react'
import { Button, Card, EmptyState, PageHeader, Select, buttonClasses } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requirePlatform } from '@/server/auth/session'
import { activityFacets, listActivity, scopeOf, type ActivityRow } from '@/server/services/admin'
import { ActivityFeed, PartnerBanner } from '../_components/admin-ui'
import { APP_TIME_ZONE } from '@/lib/datetime'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function humanize(s: string): string {
  const x = s.replace(/[._-]+/g, ' ').trim()
  return x.charAt(0).toUpperCase() + x.slice(1)
}

export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePlatform()
  const scope = scopeOf(user)
  const sp = await searchParams
  const type = first(sp.type)?.slice(0, 80) || undefined
  const tenantId = first(sp.tenant) || undefined

  const [t, format, locale, rows, facets] = await Promise.all([
    getTranslations('admin'),
    getFormatter(),
    getLocale(),
    listActivity(user, { type, tenantId, limit: 300 }),
    activityFacets(user),
  ])
  const now = Date.now()
  const eventLabel = (ty: string) => {
    const key = ty.replace(/[.]/g, '_')
    return t.has(`events.${key}`) ? t(`events.${key}`) : humanize(ty)
  }

  // Group by Shanghai calendar day.
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE })
  const groups: { day: string; date: Date; items: ActivityRow[] }[] = []
  for (const r of rows) {
    const d = dayKey.format(r.createdAt)
    const g = groups[groups.length - 1]
    if (g && g.day === d) g.items.push(r)
    else groups.push({ day: d, date: r.createdAt, items: [r] })
  }

  return (
    <div className="flex flex-col gap-5">
      <PartnerBanner scope={scope} />
      <PageHeader
        eyebrow={t('activity.eyebrow')}
        title={t('activity.title')}
        description={t('activity.description')}
        className="mb-1"
      />

      <form method="get" action="/admin/activity" className="flex flex-wrap items-center gap-2">
        <Select name="type" defaultValue={type ?? ''} aria-label={t('activity.filters.type')} className="w-56">
          <option value="">{t('activity.filters.allTypes')}</option>
          {facets.types.map((ty) => (
            <option key={ty} value={ty}>
              {eventLabel(ty)}
            </option>
          ))}
        </Select>
        <Select name="tenant" defaultValue={tenantId ?? ''} aria-label={t('activity.filters.tenant')} className="w-64">
          <option value="">{t('activity.filters.allTenants')}</option>
          {facets.tenants.map((tn) => (
            <option key={tn.id} value={tn.id}>
              {pick(locale, tn.name, tn.nameZh)}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          {t('common.apply')}
        </Button>
        {type || tenantId ? (
          <Link href="/admin/activity" className={buttonClasses({ variant: 'ghost' })}>
            {t('common.reset')}
          </Link>
        ) : null}
      </form>

      {groups.length === 0 ? (
        <EmptyState icon={Activity} title={t('activity.empty.title')} description={t('activity.empty.description')} />
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <Card
              key={g.day}
              title={
                <time dateTime={g.day} className="tabular-nums">
                  {format.dateTime(g.date, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' })}
                </time>
              }
              actions={<span className="text-label text-subtle tabular-nums">{g.items.length}</span>}
            >
              <ActivityFeed items={g.items} now={now} locale={locale} dense />
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
