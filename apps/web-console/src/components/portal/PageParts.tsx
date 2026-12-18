/**
 * Page building blocks for the customer portal and verifier surfaces.
 *
 * Thin wrappers over the "Visual language" utilities in globals.css
 * (`.page-title`, `.panel`, `.kpi-strip`, `.data-table`, `.chip`) so every
 * page header, KPI strip and table empty state reads the same. Server-safe:
 * no state, no effects.
 */
import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  lede,
  actions,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="page-eyebrow mb-1">{eyebrow}</p> : null}
        <h1 className="page-title">{title}</h1>
        {lede ? <p className="page-lede">{lede}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export type KpiTone = 'good' | 'warn' | 'bad'

const KPI_TONE: Record<KpiTone, string> = {
  good: '!text-[var(--status-success-fg)]',
  warn: '!text-[var(--status-warn-fg)]',
  bad: '!text-[var(--status-danger-fg)]',
}

export function Kpi({
  label,
  value,
  unit,
  meta,
  tone,
}: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  meta?: ReactNode
  tone?: KpiTone
}) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? <p className={`kpi-meta ${tone ? KPI_TONE[tone] : ''}`}>{meta}</p> : null}
    </div>
  )
}

/** Hairline KPI strip; collapses to a 2-column grid below `lg`. */
export function KpiStrip({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section
      className="kpi-strip mb-6 max-lg:!grid-flow-row max-lg:grid-cols-2 max-lg:[&>.kpi:nth-child(odd)]:!border-l-0 max-lg:[&>.kpi:nth-child(n+3)]:border-t max-lg:[&>.kpi:nth-child(n+3)]:border-[var(--surface-divider)]"
      aria-label={label}
    >
      {children}
    </section>
  )
}

export function Panel({
  title,
  sub,
  actions,
  flush = false,
  className = '',
  children,
}: {
  title?: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  /** Drop the body padding — for tables and divided lists that run edge to edge. */
  flush?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`panel overflow-hidden ${className}`}>
      {title || actions ? (
        <header className="panel-head !items-center">
          <div className="min-w-0">
            {title ? <h2 className="panel-title">{title}</h2> : null}
            {sub ? <p className="panel-sub mt-0.5">{sub}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={flush ? '' : 'p-[18px]'}>{children}</div>
    </section>
  )
}

/** Horizontal-scroll wrapper so wide tables never wrap their columns. */
export function TableScroll({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>
}

export function TableEmpty({
  colSpan,
  title,
  hint,
}: {
  colSpan: number
  title: ReactNode
  hint?: ReactNode
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="!h-auto !py-12 text-center">
        {/* On narrow screens the table scrolls; pin the message to the visible width. */}
        <div className="max-sm:sticky max-sm:left-0 max-sm:w-[calc(100vw-96px)]">
          <p className="text-[14px] font-medium text-[var(--fg-default)]">{title}</p>
          {hint ? <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">{hint}</p> : null}
        </div>
      </td>
    </tr>
  )
}

/** Inline empty block for panels that aren't tables. */
export function BlockEmpty({
  title,
  hint,
  action,
}: {
  title: ReactNode
  hint?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[14px] font-medium text-[var(--fg-default)]">{title}</p>
      {hint ? (
        <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">{hint}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

/** Thin progress / magnitude bar. `pct` is clamped to 0–100. */
export function Meter({
  pct,
  color = 'var(--color-accent)',
  className = 'w-28',
}: {
  pct: number
  color?: string
  className?: string
}) {
  const w = Math.max(0, Math.min(100, pct))
  return (
    <span
      className={`inline-block h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)] align-middle ${className}`}
      aria-hidden
    >
      <span className="block h-full rounded-full" style={{ width: `${w}%`, background: color }} />
    </span>
  )
}

/**
 * Shared form-control styling (inputs, selects). 34px tall to line up with
 * `.btn-primary` / `.btn-ghost` (the 14px root makes `h-9` only 31.5px).
 * Recessed obsidian fill so fields read as wells inside a raised panel;
 * read-only values get the muted "system-assigned" treatment (VolTrail).
 */
export const FIELD_CLS =
  'h-[34px] w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-recessed)] px-3 text-[13px] text-[var(--fg-default)] outline-none transition-[border-color,box-shadow] duration-[var(--motion-fast)] placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus:border-[var(--color-accent)] focus:[box-shadow:0_0_0_3px_var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 [&[readonly]]:text-[var(--fg-muted)] [&>option]:bg-[var(--surface-raised)] [&>option]:text-[var(--fg-default)]'

export const FIELD_LABEL_CLS = 'mb-1.5 block text-[12px] font-medium text-[var(--fg-muted)]'

/**
 * Callout for notes / warnings; tokenised tones only. VolTrail treatment:
 * muted status tint, hairline in the tone's hue, the title carries the
 * colour and the body stays in readable neutral text. Without a title the
 * body itself carries the tone, so status is never lost.
 */
export function Callout({
  tone = 'neutral',
  title,
  children,
  className = '',
}: {
  tone?: 'neutral' | 'warn' | 'success' | 'danger' | 'info'
  title?: ReactNode
  children: ReactNode
  className?: string
}) {
  const t = {
    neutral: {
      box: 'border-[var(--surface-border)] bg-[var(--surface-raised)]',
      fg: 'text-[var(--fg-default)]',
    },
    warn: {
      box: 'border-[color-mix(in_srgb,var(--status-warn-fg)_22%,transparent)] bg-[var(--status-warn-bg)]',
      fg: 'text-[var(--status-warn-fg)]',
    },
    success: {
      box: 'border-[color-mix(in_srgb,var(--status-success-fg)_22%,transparent)] bg-[var(--status-success-bg)]',
      fg: 'text-[var(--status-success-fg)]',
    },
    danger: {
      box: 'border-[color-mix(in_srgb,var(--status-danger-fg)_22%,transparent)] bg-[var(--status-danger-bg)]',
      fg: 'text-[var(--status-danger-fg)]',
    },
    info: {
      box: 'border-[color-mix(in_srgb,var(--status-info-fg)_22%,transparent)] bg-[var(--status-info-bg)]',
      fg: 'text-[var(--status-info-fg)]',
    },
  }[tone]
  const body = title ? 'text-[var(--fg-muted)]' : tone === 'neutral' ? 'text-[var(--fg-muted)]' : t.fg
  return (
    <div
      className={`rounded-[var(--radius-lg)] border px-4 py-3 text-[13px] leading-relaxed ${t.box} ${body} ${className}`}
    >
      {title ? <p className={`mb-0.5 font-semibold ${t.fg}`}>{title}</p> : null}
      {children}
    </div>
  )
}

/** Tonnes from kilograms, keeping precision for small lots. */
export function fmtTonnesFromKg(kg: number): string {
  return fmtTonnes(kg / 1000)
}

export function fmtTonnes(t: number): string {
  if (t === 0) return '0'
  if (Math.abs(t) < 10) return t.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return Math.round(t).toLocaleString()
}
