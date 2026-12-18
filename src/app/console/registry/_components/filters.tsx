'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import { Select } from '@/components/ui'

export interface FilterOption {
  value: string
  label: string
}

export function RegistryFilters({
  subjectTypes,
  groups,
  verifications,
  sources,
}: {
  subjectTypes: FilterOption[]
  groups: FilterOption[]
  verifications: FilterOption[]
  sources: FilterOption[]
}) {
  const t = useTranslations('registry')
  const router = useRouter()
  const sp = useSearchParams()
  const qRef = useRef<HTMLInputElement>(null)

  const push = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp.toString())
    next.delete('dp')
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    const qs = next.toString()
    router.push(qs ? `/console/registry?${qs}` : '/console/registry', { scroll: false })
  }

  const active = ['subject', 'group', 'verification', 'source', 'q'].some((k) => sp.get(k))

  return (
    <div className="flex w-full flex-col gap-2 lg:flex-row lg:items-center">
      <form
        role="search"
        className="relative min-w-0 flex-1"
        onSubmit={(e) => {
          e.preventDefault()
          push({ q: qRef.current?.value.trim() ?? '' })
        }}
      >
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
          aria-hidden
        />
        <label htmlFor="reg-q" className="sr-only">
          {t('filters.search')}
        </label>
        <input
          id="reg-q"
          ref={qRef}
          defaultValue={sp.get('q') ?? ''}
          placeholder={t('filters.search')}
          className="h-9 w-full rounded-control border border-border bg-surface pr-3 pl-9 text-sm text-fg outline-none placeholder:text-subtle focus:border-accent focus:ring-3 focus:ring-accent/15"
        />
      </form>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
        <FilterSelect
          label={t('filters.subject')}
          value={sp.get('subject') ?? ''}
          options={subjectTypes}
          onChange={(v) => push({ subject: v })}
        />
        <FilterSelect
          label={t('filters.group')}
          value={sp.get('group') ?? ''}
          options={groups}
          onChange={(v) => push({ group: v })}
        />
        <FilterSelect
          label={t('filters.verification')}
          value={sp.get('verification') ?? ''}
          options={verifications}
          onChange={(v) => push({ verification: v })}
        />
        <FilterSelect
          label={t('filters.source')}
          value={sp.get('source') ?? ''}
          options={sources}
          onChange={(v) => push({ source: v })}
        />
      </div>
      {active ? (
        <button
          type="button"
          onClick={() => router.push('/console/registry', { scroll: false })}
          className="inline-flex h-9 items-center gap-1 rounded-control px-2.5 text-caption text-muted hover:bg-surface-2 hover:text-fg"
        >
          <X className="size-3.5" aria-hidden />
          {t('filters.clear')}
        </button>
      ) : null}
    </div>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: FilterOption[]
  onChange: (v: string) => void
}) {
  return (
    <div className="lg:w-44">
      <Select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={value ? 'border-accent/40 text-fg' : 'text-muted'}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  )
}
