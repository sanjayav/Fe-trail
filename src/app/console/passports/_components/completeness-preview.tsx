'use client'

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { CircleAlert, CircleCheck, CircleDashed } from 'lucide-react'
import { Card, Progress } from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { cn } from '@/lib/cn'
import type { PreviewResult } from '../_lib/preview'

export function CompletenessPreview({
  preview,
  productId,
  passportId,
}: {
  preview: PreviewResult
  productId: string | null
  passportId?: string
}) {
  const t = useTranslations('passports.wizard.completeness')
  const tc = useTranslations('common')
  const locale = useLocale()
  const groups = [...new Set(preview.items.map((i) => i.group))]
  const label = (key: string) => {
    const def = ATTRIBUTE_BY_KEY[key]
    return def ? (locale === 'zh-CN' ? def.labelZh : def.label) : key
  }
  const tasksHref = `/console/tasks?${new URLSearchParams({
    ...(productId ? { product: productId } : {}),
    ...(passportId ? { passport: passportId } : {}),
    attributes: preview.missingMandatory.join(','),
  }).toString()}`

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card padded={false}>
        <div className="divide-y divide-border">
          {groups.map((g) => {
            const items = preview.items.filter((i) => i.group === g)
            const filled = items.filter((i) => i.present).length
            return (
              <div key={g} className="px-5 py-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="heading-sm text-fg">{tc(`groups.${g}`)}</h3>
                  <span className="text-label text-subtle tabular-nums">
                    {filled}/{items.length}
                  </span>
                </div>
                <ul className="grid gap-1.5">
                  {items.map((i) => (
                    <li key={i.key} className="flex items-center justify-between gap-3 text-caption">
                      <span className="flex min-w-0 items-center gap-2">
                        {i.present ? (
                          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                        ) : i.necessity === 'mandatory' ? (
                          <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />
                        ) : (
                          <CircleDashed aria-hidden className="size-4 shrink-0 text-subtle" />
                        )}
                        <span className={cn('truncate', i.present ? 'text-fg' : 'text-muted')}>{label(i.key)}</span>
                        <span className="sr-only">{i.present ? t('present') : t('missing')}</span>
                      </span>
                      <span className="shrink-0 text-label text-subtle">
                        {i.present
                          ? i.derived
                            ? t('derived')
                            : i.verification
                              ? tc(`verification.${i.verification}`)
                              : ''
                          : tc(`necessity.${i.necessity}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </Card>
      <div className="grid content-start gap-4">
        <Card>
          <div className="kpi tabular-nums">{preview.percent}%</div>
          <div className="mt-1 text-caption text-muted">
            {t('mandatoryFilled', { filled: preview.mandatoryFilled, total: preview.mandatoryTotal })}
          </div>
          <Progress
            className="mt-3"
            value={preview.percent}
            tone={preview.percent >= 100 ? 'success' : 'accent'}
            label={t('title')}
          />
          <div className="mt-3 text-label text-subtle">
            {t('filled', { filled: preview.filled, total: preview.total })}
          </div>
          {preview.unverified > 0 ? (
            <div className="mt-1 text-label text-warning">{t('unverified', { count: preview.unverified })}</div>
          ) : null}
        </Card>
        <Card title={t('missingTitle')}>
          {preview.missingMandatory.length === 0 ? (
            <p className="flex items-center gap-2 text-caption text-success">
              <CircleCheck aria-hidden className="size-4" />
              {t('allMandatory')}
            </p>
          ) : (
            <>
              <ul className="grid gap-1.5 text-caption">
                {preview.missingMandatory.map((k) => (
                  <li key={k} className="flex items-center gap-2 text-fg">
                    <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />
                    {label(k)}
                  </li>
                ))}
              </ul>
              <Link href={tasksHref} className="mt-4 inline-flex text-caption font-medium text-accent hover:underline">
                {t('requestData')} →
              </Link>
              <p className="mt-2 text-label text-subtle">{t('canStillCreate')}</p>
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
