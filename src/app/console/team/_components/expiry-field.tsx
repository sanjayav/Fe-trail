'use client'

import { useId, useMemo, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { CalendarClock } from 'lucide-react'
import { Input } from '@/components/ui'
import { cn } from '@/lib/cn'
import { APP_TIME_ZONE } from '@/lib/datetime'

export type ExpiryPreset = 'none' | '7' | '30' | '90' | 'custom'
const PRESETS: ExpiryPreset[] = ['none', '7', '30', '90', 'custom']

/** Today's calendar date in the business time zone, as YYYY-MM-DD. */
export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date())
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Expiry picker with presets — No expiry · 7 · 30 · 90 days · Custom date.
 * Emits a hidden `name` input holding YYYY-MM-DD (empty = no expiry); the server
 * reads it as the end of that day in Asia/Shanghai.
 */
export function ExpiryField({
  name = 'validUntil',
  defaultPreset = 'none',
  label,
  hint,
  noneLabel,
  endsLabel,
  className,
}: {
  name?: string
  defaultPreset?: ExpiryPreset
  label?: string
  hint?: string
  /** label of the "no expiry" preset (e.g. "No deadline") */
  noneLabel?: string
  /** override for the "Expires on {date}" line; receives the formatted date */
  endsLabel?: (date: string) => string
  className?: string
}) {
  const t = useTranslations('team.expiry')
  const format = useFormatter()
  const id = useId()
  const today = useMemo(() => todayIso(), [])
  const [preset, setPreset] = useState<ExpiryPreset>(defaultPreset)
  const [custom, setCustom] = useState<string>(addDaysIso(today, 30))

  const value = preset === 'none' ? '' : preset === 'custom' ? custom : addDaysIso(today, Number(preset))
  const ends = value ? new Date(`${value}T12:00:00+08:00`) : null

  return (
    <fieldset className={cn('flex flex-col gap-2', className)}>
      <legend className="mb-1.5 text-sm font-medium text-fg">{label ?? t('label')}</legend>
      <input type="hidden" name={name} value={value} />
      <div
        role="radiogroup"
        className="inline-flex w-fit flex-wrap gap-1 rounded-control border border-border bg-surface-2 p-1"
      >
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={preset === p}
            onClick={() => setPreset(p)}
            className={cn(
              'rounded-[6px] px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
              preset === p ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
            )}
          >
            {p === 'none' ? (noneLabel ?? t('none')) : p === 'custom' ? t('custom') : t('days', { n: Number(p) })}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <Input
          id={`${id}-date`}
          type="date"
          aria-label={t('custom')}
          min={addDaysIso(today, 1)}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="w-48 tabular-nums"
        />
      )}
      <p className="flex items-center gap-1.5 text-caption text-muted">
        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
        {ends
          ? (endsLabel ?? ((date: string) => t('endsOn', { date })))(format.dateTime(ends, { dateStyle: 'long' }))
          : (hint ?? t('noneHint'))}
      </p>
    </fieldset>
  )
}
