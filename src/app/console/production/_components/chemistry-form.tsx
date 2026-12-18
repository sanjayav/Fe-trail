'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { FlaskConical } from 'lucide-react'
import { Button, Field, FormMessage, Input, Sheet, SubmitButton } from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { initialActionState, type ActionResult } from '@/lib/action'
import { recordChemistryAction } from '../actions'
import { CHEMISTRY_KEYS } from '../chemistry'

export function ChemistryButton({
  heatId,
  heatCode,
  current,
}: {
  heatId: string
  heatCode: string
  current: Record<string, string>
}) {
  const t = useTranslations('production')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [state, action] = useActionState<ActionResult, FormData>(recordChemistryAction, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <FlaskConical aria-hidden />
        {t('chemistry.button')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t('chemistry.title', { code: heatCode })}
        description={t('chemistry.description')}
        size="sm"
      >
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="traceUnitId" value={heatId} />
          <div className="grid grid-cols-2 gap-4">
            {CHEMISTRY_KEYS.map((k) => {
              const a = ATTRIBUTE_BY_KEY[k]
              return (
                <Field
                  key={k}
                  label={a ? (locale === 'zh-CN' ? a.labelZh : a.label) : k}
                  htmlFor={`chem-${k}`}
                  error={fe?.[k]}
                >
                  <div className="relative">
                    <Input
                      id={`chem-${k}`}
                      name={k}
                      type="number"
                      inputMode="decimal"
                      step="0.0001"
                      min="0"
                      max="5"
                      defaultValue={current[k] ?? ''}
                      className="pr-8 tabular-nums"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-subtle">
                      %
                    </span>
                  </div>
                </Field>
              )
            })}
          </div>
          <p className="text-caption text-muted">{t('chemistry.note')}</p>
          <FormMessage state={state.ok ? null : state} />
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <SubmitButton pendingLabel={t('chemistry.saving')}>{t('chemistry.submit')}</SubmitButton>
          </div>
        </form>
      </Sheet>
    </>
  )
}
