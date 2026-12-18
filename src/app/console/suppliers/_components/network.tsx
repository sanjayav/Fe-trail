import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Check, FlaskConical, ShieldCheck, ShoppingBag, Truck, type LucideIcon } from 'lucide-react'
import { Badge, StatusBadge } from '@/components/ui'
import type { SupplierRow } from '@/server/services/suppliers'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { PIPELINE } from '../_lib/constants'

/** invited → onboarding → active, with the current state marked (icon + text, never colour alone). */
export function StatusPipeline({ status, className }: { status: string; className?: string }) {
  const t = useTranslations('suppliers')
  if (status === 'suspended') return <StatusBadge status="suspended" />
  const idx = PIPELINE.indexOf(status as (typeof PIPELINE)[number])
  return (
    <span
      className={cn('inline-flex items-center gap-1', className)}
      aria-label={t('pipeline.label', { status: t(`pipeline.${status}`) })}
    >
      {PIPELINE.map((s, i) => {
        const done = i < idx || (i === idx && s === 'active')
        const current = i === idx
        return (
          <span key={s} className="inline-flex items-center gap-1">
            <span
              className={cn(
                'grid size-4 place-items-center rounded-full border text-[9px]',
                done
                  ? 'border-success bg-success-soft text-success'
                  : current
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border text-subtle',
              )}
              aria-hidden
            >
              {done ? (
                <Check className="size-2.5" strokeWidth={3} />
              ) : current ? (
                <span className="size-1.5 rounded-full bg-current" />
              ) : null}
            </span>
            {current ? (
              <span className={cn('text-xs', s === 'active' ? 'text-success' : 'text-fg')}>{t(`pipeline.${s}`)}</span>
            ) : null}
            {i < PIPELINE.length - 1 ? (
              <span className={cn('h-px w-3', i < idx ? 'bg-success' : 'bg-border')} aria-hidden />
            ) : null}
          </span>
        )
      })}
    </span>
  )
}

const ROLE_ICON: Record<string, LucideIcon> = {
  lab: FlaskConical,
  verifier: ShieldCheck,
  customer: ShoppingBag,
  logistics: Truck,
}

/** Primary role (supplier / sub-supplier / lab / verifier / customer) plus functional role chips. */
export function RoleBadges({ row, max = 2 }: { row: Pick<SupplierRow, 'kind' | 'tier' | 'roles'>; max?: number }) {
  const t = useTranslations('suppliers')
  const primary =
    row.kind === 'customer'
      ? 'customer'
      : row.kind === 'third_party'
        ? row.roles.includes('verifier')
          ? 'verifier'
          : 'lab'
        : row.tier > 1
          ? 'sub_supplier'
          : 'supplier'
  const Icon = ROLE_ICON[primary]
  const extra = row.roles.filter((r) => r !== 'lab' && r !== 'verifier')
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={primary === 'sub_supplier' ? 'accent' : primary === 'supplier' ? 'neutral' : 'info'} icon={Icon}>
        {t(`primaryRoles.${primary}`)}
      </Badge>
      {extra.slice(0, max).map((r) => (
        <span key={r} className="rounded-full border border-border px-1.5 py-px text-[11px] text-muted">
          {t.has(`roles.${r}`) ? t(`roles.${r}`) : r}
        </span>
      ))}
      {extra.length > max ? <span className="text-[11px] text-subtle">+{extra.length - max}</span> : null}
    </span>
  )
}

export function PartyName({
  row,
  locale,
  href = true,
}: {
  row: Pick<SupplierRow, 'id' | 'name' | 'nameZh'>
  locale: string
  href?: boolean
}) {
  const primary = pick(locale, row.name, row.nameZh)
  const secondary = locale === 'zh-CN' ? (row.nameZh ? row.name : null) : row.nameZh
  const inner = (
    <>
      <span className="block truncate font-medium text-fg">{primary}</span>
      {secondary && secondary !== primary ? (
        <span className="block truncate text-xs text-muted" lang={locale === 'zh-CN' ? 'en' : 'zh-CN'}>
          {secondary}
        </span>
      ) : null}
    </>
  )
  return href ? (
    <Link href={`/console/suppliers/${row.id}`} className="block min-w-0 hover:[&>span:first-child]:text-accent">
      {inner}
    </Link>
  ) : (
    <span className="block min-w-0">{inner}</span>
  )
}
