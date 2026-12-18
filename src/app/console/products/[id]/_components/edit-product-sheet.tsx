'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { Button, Field, FormMessage, Input, Sheet, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { updateProductAction } from '../actions'

export interface EditableProduct {
  id: string
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string | null
  gtin: string | null
  description: string | null
  descriptionZh: string | null
  referencePcf: number | null
}

const FORM_ID = 'edit-product-form'

export function EditProductSheet({ product }: { product: EditableProduct }) {
  const t = useTranslations('products')
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<ActionResult, FormData>(updateProductAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  const fe = state.ok ? undefined : state.fieldErrors
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden />
        {t('actions.edit')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={t('edit.title')}
        description={t('edit.description')}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={FORM_ID} loading={pending}>
              {t('actions.save')}
            </Button>
          </div>
        }
      >
        <form id={FORM_ID} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="productId" value={product.id} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('fields.name')} htmlFor="ep-name" required error={fe?.name}>
              <Input id="ep-name" name="name" defaultValue={product.name} required minLength={2} maxLength={160} />
            </Field>
            <Field label={t('fields.nameZh')} htmlFor="ep-name-zh" error={fe?.nameZh}>
              <Input id="ep-name-zh" name="nameZh" defaultValue={product.nameZh ?? ''} maxLength={160} lang="zh-CN" />
            </Field>
            <Field label={t('fields.gradeEn')} htmlFor="ep-grade" required error={fe?.gradeEn}>
              <Input
                id="ep-grade"
                name="gradeEn"
                defaultValue={product.gradeEn}
                required
                maxLength={60}
                className="font-mono"
              />
            </Field>
            <Field label={t('fields.gradeGb')} htmlFor="ep-grade-gb" error={fe?.gradeGb}>
              <Input
                id="ep-grade-gb"
                name="gradeGb"
                defaultValue={product.gradeGb ?? ''}
                maxLength={60}
                className="font-mono"
              />
            </Field>
            <Field label={t('fields.standard')} htmlFor="ep-std" error={fe?.standard}>
              <Input id="ep-std" name="standard" defaultValue={product.standard ?? ''} maxLength={120} />
            </Field>
            <Field label={t('fields.cnCode')} htmlFor="ep-cn" required hint={t('hints.cnCode')} error={fe?.cnCode}>
              <Input
                id="ep-cn"
                name="cnCode"
                defaultValue={product.cnCode ?? ''}
                required
                inputMode="numeric"
                pattern="\d{4,8}"
                maxLength={8}
                className="font-mono tabular-nums"
              />
            </Field>
            <Field label={t('fields.gtin')} htmlFor="ep-gtin" hint={t('hints.gtin')} error={fe?.gtin}>
              <Input
                id="ep-gtin"
                name="gtin"
                defaultValue={product.gtin ?? ''}
                inputMode="numeric"
                pattern="\d{8,14}"
                maxLength={14}
                className="font-mono tabular-nums"
              />
            </Field>
            <Field
              label={t('fields.referencePcf')}
              htmlFor="ep-pcf"
              hint={t('hints.referencePcf')}
              error={fe?.referencePcf}
            >
              <Input
                id="ep-pcf"
                name="referencePcf"
                type="number"
                step="0.01"
                min="0"
                max="50"
                defaultValue={product.referencePcf ?? ''}
                className="tabular-nums"
              />
            </Field>
          </div>
          <Field label={t('fields.description')} htmlFor="ep-desc">
            <Textarea
              id="ep-desc"
              name="description"
              rows={3}
              defaultValue={product.description ?? ''}
              maxLength={2000}
            />
          </Field>
          <Field label={t('fields.descriptionZh')} htmlFor="ep-desc-zh">
            <Textarea
              id="ep-desc-zh"
              name="descriptionZh"
              rows={3}
              defaultValue={product.descriptionZh ?? ''}
              maxLength={2000}
              lang="zh-CN"
            />
          </Field>
          {!state.ok && <FormMessage state={state} />}
        </form>
      </Sheet>
    </>
  )
}
