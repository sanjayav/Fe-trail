'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ArrowRight, Info } from 'lucide-react'
import { Badge, Button, Dialog, FormMessage } from '@/components/ui'
import { DATA_SETS } from '@/domain/datasets'
import type { DataSetVersion } from '@/server/db/schema'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { initialActionState, type ActionResult } from '@/lib/action'
import { setDataSetAction } from '../actions'
import { DATA_SET_OPTIONS, dataSetStats } from '../../_lib/catalog'

export function DataSetSwitcher({
  productId,
  current,
  canManage,
}: {
  productId: string
  current: DataSetVersion
  canManage: boolean
}) {
  const t = useTranslations('products')
  const locale = useLocale()
  const [target, setTarget] = useState<DataSetVersion | null>(null)
  const [state, action, pending] = useActionState<ActionResult, FormData>(setDataSetAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setTarget(null)
    }
  }, [state])

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {DATA_SET_OPTIONS.map((v) => {
        const d = DATA_SETS[v]
        const st = dataSetStats(v)
        const active = v === current
        return (
          <div
            key={v}
            className={cn(
              'flex flex-col gap-2 rounded-[var(--radius-card)] border p-4',
              active ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={cn('font-mono text-lg tabular-nums', active ? 'text-accent' : 'text-fg')}>{v}</span>
              {active ? <Badge tone="accent">{t('dataSet.current')}</Badge> : null}
            </div>
            <p className="text-sm font-medium text-fg">{pick(locale, d.name, d.nameZh)}</p>
            <p className="text-xs leading-relaxed text-muted">{pick(locale, d.summary, d.summaryZh)}</p>
            <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-1 text-xs text-subtle tabular-nums">
              <span>{t('dataSet.attributesCount', { n: st.total })}</span>
              <span>{t('dataSet.mandatoryCount', { n: st.mandatory })}</span>
            </p>
            {canManage && !active ? (
              <Button variant="secondary" size="sm" className="mt-1 self-start" onClick={() => setTarget(v)}>
                {t('dataSet.switchTo', { v })}
              </Button>
            ) : null}
          </div>
        )
      })}

      <Dialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={t('dataSet.confirmTitle')}
        description={t('dataSet.confirmBody')}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setTarget(null)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form="switch-data-set" loading={pending}>
              {t('dataSet.confirm')}
            </Button>
          </div>
        }
      >
        {target ? (
          <form id="switch-data-set" action={action} className="flex flex-col gap-4">
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="version" value={target} />
            <div className="flex items-center justify-center gap-3 rounded-lg border border-border bg-surface-2 py-4 font-mono text-lg tabular-nums">
              <span className="text-muted">{current}</span>
              <ArrowRight className="size-4 text-subtle" aria-hidden />
              <span className="text-accent">{target}</span>
            </div>
            <p className="flex items-start gap-2 text-sm text-muted">
              <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
              {t('dataSet.keepVersions')}
            </p>
            {!state.ok && <FormMessage state={state} />}
          </form>
        ) : null}
      </Dialog>
    </div>
  )
}
