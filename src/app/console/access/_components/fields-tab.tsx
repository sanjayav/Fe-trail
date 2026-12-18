import { getLocale, getTranslations } from 'next-intl/server'
import { Check, ExternalLink, Globe2, Landmark, Lock, Users, type LucideIcon } from 'lucide-react'
import { Badge, buttonClasses } from '@/components/ui'
import { cn } from '@/lib/cn'
import { ATTRIBUTES, GROUP_LABELS, type AccessTier, type AttrGroup } from '@/domain/datasets'

type Audience = 'public' | 'customer' | 'authority'

/** Which data tiers each audience sees — the same rule the public passport applies (`tiersFor`). */
const SEES: Record<Audience, AccessTier[]> = {
  public: ['public'],
  customer: ['public', 'legitimate'],
  authority: ['public', 'legitimate', 'authority'],
}
const AUDIENCES: { key: Audience; icon: LucideIcon }[] = [
  { key: 'public', icon: Globe2 },
  { key: 'customer', icon: Users },
  { key: 'authority', icon: Landmark },
]
const TIER_TONE: Record<AccessTier, 'success' | 'info' | 'warning'> = {
  public: 'success',
  legitimate: 'info',
  authority: 'warning',
}

export async function FieldsTab({ previewUpi }: { previewUpi: string | null }) {
  const [t, locale] = await Promise.all([getTranslations('access.fields'), getLocale()])
  const zh = locale === 'zh-CN'
  const groups = [...new Set(ATTRIBUTES.map((a) => a.group))] as AttrGroup[]
  const count = (aud: Audience) => ATTRIBUTES.filter((a) => SEES[aud].includes(a.tier)).length
  const preview = (aud: Audience) =>
    previewUpi ? `/p/${encodeURIComponent(previewUpi)}${aud === 'public' ? '' : `?view=${aud}`}` : null

  return (
    <div className="flex flex-col gap-6">
      {/* Audiences */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {AUDIENCES.map(({ key, icon: Icon }) => {
          const href = preview(key)
          return (
            <section key={key} className="flex flex-col gap-3 card-surface p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col">
                  <span className="heading-sm text-fg">{t(`audiences.${key}.title`)}</span>
                  <span className="text-caption text-muted">{t(`audiences.${key}.who`)}</span>
                </div>
              </div>
              <p className="flex items-baseline gap-1.5">
                <span className="kpi text-fg tabular-nums">{count(key)}</span>
                <span className="text-caption text-muted">{t('fieldsOf', { total: ATTRIBUTES.length })}</span>
              </p>
              <p className="text-caption text-muted">{t(`audiences.${key}.how`)}</p>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClasses({ variant: 'secondary', size: 'sm', className: 'mt-auto w-fit' })}
                >
                  <ExternalLink aria-hidden />
                  {t(`preview.${key}`)}
                </a>
              ) : (
                <span className="mt-auto text-caption text-subtle">{t('noPublished')}</span>
              )}
            </section>
          )
        })}
      </div>

      {/* Matrix */}
      <section className="overflow-hidden card-surface">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <div>
            <h2 className="heading-sm text-fg">{t('matrixTitle')}</h2>
            <p className="mt-0.5 text-caption text-muted">{t('matrixDescription')}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['public', 'legitimate', 'authority'] as const).map((tier) => (
              <Badge key={tier} tone={TIER_TONE[tier]} dot>
                {t(`tiers.${tier}`)}
              </Badge>
            ))}
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-2/50 text-left text-label text-subtle">
                <th className="px-5 py-2.5 font-medium">{t('columns.field')}</th>
                <th className="px-3 py-2.5 font-medium">{t('columns.tier')}</th>
                {AUDIENCES.map(({ key, icon: Icon }) => (
                  <th key={key} className="w-32 px-3 py-2.5 text-center font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-3.5" aria-hidden />
                      {t(`audiences.${key}.short`)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((g) => {
              const rows = ATTRIBUTES.filter((a) => a.group === g)
              return (
                <tbody key={g} className="divide-y divide-border border-b border-border last:border-b-0">
                  <tr className="bg-surface-2/40">
                    <th
                      colSpan={5}
                      scope="rowgroup"
                      className="px-5 py-1.5 text-left text-[11px] font-semibold tracking-wide text-subtle uppercase"
                    >
                      {zh ? GROUP_LABELS[g].zh : GROUP_LABELS[g].en}
                      <span className="ml-2 font-normal normal-case">
                        {zh ? GROUP_LABELS[g].en : GROUP_LABELS[g].zh}
                      </span>
                    </th>
                  </tr>
                  {rows.map((a) => (
                    <tr key={a.key} className="transition-colors hover:bg-surface-2/50">
                      <td className="px-5 py-2">
                        <div className="flex flex-col">
                          <span className="text-fg">{zh ? a.labelZh : a.label}</span>
                          <span className="font-mono text-[11px] text-subtle">{a.key}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={TIER_TONE[a.tier]}>{t(`tiers.${a.tier}`)}</Badge>
                      </td>
                      {AUDIENCES.map(({ key }) => {
                        const sees = SEES[key].includes(a.tier)
                        return (
                          <td key={key} className="px-3 py-2 text-center">
                            {sees ? (
                              <span
                                className="mx-auto grid size-5 place-items-center rounded-full bg-success-soft text-success"
                                title={t('visible')}
                              >
                                <Check className="size-3" strokeWidth={3} aria-hidden />
                                <span className="sr-only">{t('visible')}</span>
                              </span>
                            ) : (
                              <span
                                className={cn('mx-auto grid size-5 place-items-center rounded-full text-subtle')}
                                title={t('hidden')}
                              >
                                <Lock className="size-3" aria-hidden />
                                <span className="sr-only">{t('hidden')}</span>
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              )
            })}
          </table>
        </div>
      </section>
    </div>
  )
}
