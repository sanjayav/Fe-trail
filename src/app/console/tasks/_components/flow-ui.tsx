/**
 * Small presentational pieces shared by tasks, registry, production, process
 * and the supplier portal. No hooks beyond `useTranslations`, so they render in
 * server and client components alike.
 */
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Calculator,
  CircleDashed,
  Database,
  FileText,
  FlaskConical,
  Factory,
  Hand,
  Microscope,
  Network,
  ShieldCheck,
  Truck,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Avatar, Badge, Mono, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { SourceKind, Verification } from '@/server/db/schema'
import { APP_TIME_ZONE } from '@/lib/datetime'

export type OwnerKind = 'internal' | 'supplier' | 'sub_supplier' | 'lab' | 'third_party'

const SOURCE: Record<SourceKind, { icon: LucideIcon; tone: Tone }> = {
  manual: { icon: Hand, tone: 'neutral' },
  supplier: { icon: Truck, tone: 'info' },
  lab: { icon: FlaskConical, tone: 'info' },
  calculation: { icon: Calculator, tone: 'neutral' },
  erp: { icon: Database, tone: 'neutral' },
  default: { icon: CircleDashed, tone: 'warning' },
}

export function SourceBadge({ source }: { source: SourceKind }) {
  const t = useTranslations('tasks.source')
  const s = SOURCE[source] ?? SOURCE.manual
  return (
    <Badge tone={s.tone} icon={s.icon}>
      {t(source)}
    </Badge>
  )
}

const VERIFY: Record<Verification, { icon: LucideIcon; tone: Tone }> = {
  unverified: { icon: CircleDashed, tone: 'neutral' },
  self_declared: { icon: FileText, tone: 'neutral' },
  reviewed: { icon: BadgeCheck, tone: 'success' },
  third_party_verified: { icon: ShieldCheck, tone: 'success' },
  rejected: { icon: XCircle, tone: 'danger' },
}

export function VerificationBadge({ verification }: { verification: Verification }) {
  const t = useTranslations('tasks.verification')
  const v = VERIFY[verification] ?? VERIFY.unverified
  return (
    <Badge tone={v.tone} icon={v.icon}>
      {t(verification)}
    </Badge>
  )
}

export const OWNER_STYLE: Record<OwnerKind, { icon: LucideIcon; tone: Tone }> = {
  internal: { icon: Building2, tone: 'neutral' },
  supplier: { icon: Truck, tone: 'info' },
  sub_supplier: { icon: Network, tone: 'info' },
  lab: { icon: Microscope, tone: 'warning' },
  third_party: { icon: ShieldCheck, tone: 'warning' },
}

export function OwnerKindBadge({ kind }: { kind: OwnerKind }) {
  const t = useTranslations('tasks.ownerKind')
  const s = OWNER_STYLE[kind]
  return (
    <Badge tone={s.tone} icon={s.icon}>
      {t(kind)}
    </Badge>
  )
}

/** Assignee / owner: user avatar + name, or party chip with a kind badge. */
export function OwnerChip({
  owner,
  locale,
  compact,
}: {
  owner:
    { type: 'user'; name: string } | { type: 'party'; name: string; nameZh?: string | null; kind: OwnerKind } | null
  locale: string
  compact?: boolean
}) {
  const t = useTranslations('tasks')
  if (!owner) return <span className="text-caption text-subtle italic">{t('unassigned')}</span>
  if (owner.type === 'user') {
    return (
      <span className="inline-flex min-w-0 items-center gap-2">
        <Avatar name={owner.name} size="sm" />
        <span className="truncate text-sm text-fg">{owner.name}</span>
      </span>
    )
  }
  const name = locale === 'zh-CN' && owner.nameZh ? owner.nameZh : owner.name
  const s = OWNER_STYLE[owner.kind]
  const Icon = s.icon
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', compact ? '' : 'flex-wrap')}>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-muted">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <span className="truncate text-sm text-fg">{name}</span>
      </span>
      {compact ? null : <OwnerKindBadge kind={owner.kind} />}
    </span>
  )
}

const SUBJECT_ICON: Record<string, LucideIcon> = {
  product: Factory,
  trace_unit: Factory,
  party: Truck,
  site: Building2,
  passport: FileText,
}

/** Subject (product / heat / coil / party / site) with its code in mono. */
export function SubjectLabel({
  subject,
  locale,
}: {
  subject: { type: string; code: string | null; kind: string | null; name: string | null; nameZh: string | null } | null
  locale: string
}) {
  const t = useTranslations('tasks.subject')
  if (!subject) return <span className="text-subtle">—</span>
  const Icon = SUBJECT_ICON[subject.type] ?? Factory
  const name = locale === 'zh-CN' && subject.nameZh ? subject.nameZh : subject.name
  const kindLabel =
    subject.type === 'trace_unit' && subject.kind && ['heat', 'slab', 'coil', 'lot', 'bundle'].includes(subject.kind)
      ? t(subject.kind as 'heat')
      : t(subject.type as 'product')
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon className="size-3.5 shrink-0 text-subtle" aria-hidden />
      <span className="shrink-0 text-label text-subtle">{kindLabel}</span>
      {subject.code && subject.type !== 'product' ? (
        <Mono className="truncate text-[13px]">{subject.code}</Mono>
      ) : (
        <span className="truncate text-sm text-fg">{name ?? '—'}</span>
      )}
    </span>
  )
}

/** Due date with an overdue warning (icon + text, never colour only). */
export function DueDate({ due, open, locale }: { due: Date | null; open: boolean; locale: string }) {
  const t = useTranslations('tasks')
  if (!due) return <span className="text-subtle">—</span>
  const overdue = open && due.getTime() < Date.now()
  const label = due.toLocaleDateString(locale, {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  if (!overdue) return <span className="text-sm text-muted tabular-nums">{label}</span>
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-warning tabular-nums">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
      {label}
      <span className="sr-only sm:not-sr-only sm:text-label">· {t('overdue')}</span>
    </span>
  )
}

/** Value with unit, or file name. */
export function ValueText({ value, unit, className }: { value: unknown; unit: string | null; className?: string }) {
  let text = ''
  let isFile = false
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const o = value as Record<string, unknown>
    if (typeof o.fileId === 'string') {
      isFile = true
      text = typeof o.name === 'string' ? o.name : 'file'
    } else if ('v' in o) text = String(o.v)
  } else if (value !== null && value !== undefined) text = String(value)
  if (isFile) {
    const o = value as { fileId: string }
    return (
      <a
        href={`/api/files/${o.fileId}`}
        target="_blank"
        rel="noreferrer"
        className={cn('inline-flex max-w-full items-center gap-1.5 text-sm text-accent hover:underline', className)}
      >
        <FileText className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{text}</span>
      </a>
    )
  }
  return (
    <span className={cn('text-sm text-fg tabular-nums', className)}>
      {text}
      {unit && unit !== '' ? <span className="ml-1 text-caption text-subtle">{unit}</span> : null}
    </span>
  )
}

export function EvidenceLink({ fileId, name }: { fileId: string | null; name?: string | null }) {
  const t = useTranslations('tasks')
  if (!fileId) return <span className="text-subtle">—</span>
  return (
    <a
      href={`/api/files/${fileId}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 text-caption text-accent hover:underline"
    >
      <FileText className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{name ?? t('evidence')}</span>
    </a>
  )
}

export function UserIcon() {
  return <UserRound className="size-3.5" aria-hidden />
}

/** Completeness ring (SVG). Colour carries state; the percentage is always printed. */
export function CompletenessRing({
  filled,
  total,
  size = 36,
  label,
}: {
  filled: number
  total: number
  size?: number
  label?: string
}) {
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0
  const r = (size - 5) / 2
  const c = 2 * Math.PI * r
  const tone = total === 0 ? 'text-subtle' : pct === 100 ? 'text-success' : pct > 0 ? 'text-warning' : 'text-subtle'
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${pct}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} className="stroke-border" />
        {total > 0 && pct > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
            className={cn('stroke-current', tone)}
          />
        ) : null}
      </svg>
      <span className="absolute text-[10px] font-medium text-fg tabular-nums">{total > 0 ? `${pct}` : '–'}</span>
    </span>
  )
}
