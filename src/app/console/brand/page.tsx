import { getLocale, getTranslations } from 'next-intl/server'
import { ExternalLink } from 'lucide-react'
import { PageHeader, buttonClasses } from '@/components/ui'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { BRAND_DEFAULTS, firstPublishedPassport, getBrandTheme } from '@/server/services/brand'
import enBrand from '@messages/en/brand.json'
import zhBrand from '@messages/zh-CN/brand.json'
import { BrandDesigner, type PreviewCopy } from './brand-designer'

export default async function BrandPage() {
  const ctx = await requireTenant()
  const [t, locale, theme, live] = await Promise.all([
    getTranslations('brand'),
    getLocale(),
    getBrandTheme(ctx.tenantId),
    firstPublishedPassport(ctx.tenantId),
  ])

  // The preview can switch language independently of the console, so it gets both copies.
  const copy: { en: PreviewCopy; 'zh-CN': PreviewCopy } = {
    en: enBrand.passportPreview,
    'zh-CN': zhBrand.passportPreview,
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          live ? (
            // Plain <a>: /p/ lives on the passport host, so a prefetching <Link> would fail cross-origin.
            <a
              href={`/p/${encodeURIComponent(live.upi)}`}
              target="_blank"
              rel="noopener"
              className={buttonClasses({ variant: 'secondary' })}
            >
              {t('viewLive')}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : undefined
        }
      />
      <BrandDesigner
        canManage={can(ctx, 'brand.manage', { type: 'org' })}
        uiLocale={locale === 'en' ? 'en' : 'zh-CN'}
        initial={{
          accent: theme?.accent ?? BRAND_DEFAULTS.accent,
          preset: theme?.preset ?? BRAND_DEFAULTS.preset,
          tagline: theme?.tagline ?? '',
          taglineZh: theme?.taglineZh ?? '',
          contactEmail: theme?.contactEmail ?? '',
          showPlatformCredit: theme?.showPlatformCredit ?? BRAND_DEFAULTS.showPlatformCredit,
          logoFileId: theme?.logoFileId ?? null,
          logoDarkFileId: theme?.logoDarkFileId ?? null,
        }}
        tenant={{ name: ctx.tenant.name, nameZh: ctx.tenant.nameZh }}
        product={
          live
            ? {
                name: live.productName,
                nameZh: live.productNameZh,
                grade: live.gradeGb ? `${live.gradeEn} / ${live.gradeGb}` : live.gradeEn,
              }
            : null
        }
        copy={copy}
      />
    </div>
  )
}
