'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'
import {
  Building2,
  Clock,
  Database,
  FileBadge2,
  Handshake,
  MousePointerClick,
  Package,
  ScanSearch,
  Search,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, Badge } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { ScopeType } from '@/server/db/schema'
import type { AccessMapData, MapGrant, MapGroup, MapPerson, MapRole, MapScope } from './map-data'

const ROW = 36
const HEAD = 30
const GAP = 10
const LEFT_W = 196
const MID_W = 176
const RIGHT_W = 236
const INDENT = 14

const SCOPE_ICON: Record<ScopeType, LucideIcon> = {
  org: Building2,
  product: Package,
  step: Workflow,
  passport: FileBadge2,
  masterdata: Database,
  party: Handshake,
}
const SIDE_DOT: Record<MapRole['side'], string> = {
  producer: 'bg-accent',
  supplier: 'bg-info',
  third_party: 'bg-success',
  customer: 'bg-warning',
}
const GROUPS: MapGroup[] = ['internal', 'supplier', 'third_party', 'customer']

type Focus = { kind: 'person'; id: string } | { kind: 'role'; id: string } | { kind: 'scope'; id: string } | null

interface Placed<T> {
  item: T
  y: number
}
type Header = { label: string; y: number; count?: number }

/** Grants that give someone access at a scope node, and why. */
function coverage(scope: MapScope, data: AccessMapData) {
  const parent = scope.parent ? data.scopes.find((s) => s.key === scope.parent) : undefined
  const children = new Set(
    data.scopes.filter((s) => s.parent === scope.key && scope.type === 'product').map((s) => s.key),
  )
  const direct = data.grants.filter((g) => g.scope === scope.key)
  const fromOrg = scope.key === 'org' ? [] : data.grants.filter((g) => g.scope === 'org')
  const fromProduct =
    (scope.type === 'step' || scope.type === 'passport') && parent?.type === 'product'
      ? data.grants.filter((g) => g.scope === parent.key)
      : []
  const within = scope.type === 'product' ? data.grants.filter((g) => children.has(g.scope)) : []
  return { direct, fromOrg, fromProduct, fromProductLabel: parent?.label ?? '', within }
}

export function AccessMap({ data }: { data: AccessMapData }) {
  const t = useTranslations('access.map')
  const tt = useTranslations('team')
  const reduce = useReducedMotion()
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(820)
  const [hover, setHover] = useState<Focus>(null)
  const [selected, setSelected] = useState<Focus>(null)
  const [hidden, setHidden] = useState<Set<MapGroup>>(new Set())
  const [query, setQuery] = useState('')

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      if (e) setWidth(Math.max(680, Math.floor(e.contentRect.width)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ── Visible data (group filters + search) ────────────────────────────────
  const q = query.trim().toLowerCase()
  const people = useMemo(
    () =>
      data.people.filter(
        (p) => !hidden.has(p.group) && (!q || p.name.toLowerCase().includes(q) || p.sub.toLowerCase().includes(q)),
      ),
    [data.people, hidden, q],
  )
  const visibleIds = useMemo(() => new Set(people.map((p) => p.id)), [people])
  const grants = useMemo(() => data.grants.filter((g) => visibleIds.has(g.userId)), [data.grants, visibleIds])
  const view = useMemo<AccessMapData>(() => ({ ...data, people, grants }), [data, people, grants])

  // ── Layout ───────────────────────────────────────────────────────────────
  const layout = useMemo(() => {
    const left: Placed<MapPerson>[] = []
    const leftHeads: Header[] = []
    let y = 0
    for (const g of GROUPS) {
      const ps = people.filter((p) => p.group === g)
      if (!ps.length) continue
      leftHeads.push({ label: t(`groups.${g}`), y, count: ps.length })
      y += HEAD
      for (const p of ps) {
        left.push({ item: p, y: y + ROW / 2 })
        y += ROW
      }
      y += GAP
    }
    const leftH = y

    const mid: Placed<MapRole>[] = []
    const midHeads: Header[] = []
    y = 0
    for (const side of ['producer', 'supplier', 'third_party', 'customer'] as const) {
      const rs = data.roles.filter((r) => r.side === side)
      if (!rs.length) continue
      midHeads.push({ label: tt(`sides.${side}`), y })
      y += HEAD
      for (const r of rs) {
        mid.push({ item: r, y: y + ROW / 2 })
        y += ROW
      }
      y += GAP
    }
    const midH = y

    const right: Placed<MapScope>[] = []
    const rightHeads: Header[] = []
    y = 0
    let section: MapScope['section'] | null = null
    for (const s of data.scopes) {
      if (s.section !== section) {
        section = s.section
        if (section !== 'org') {
          y += GAP
          rightHeads.push({ label: t(`sections.${section}`), y })
          y += HEAD
        }
      }
      right.push({ item: s, y: y + ROW / 2 })
      y += ROW
    }
    const rightH = y

    const height = Math.max(leftH, midH, rightH, 320)
    const off = (h: number) => Math.max(0, (height - h) / 2)
    const midOff = off(midH)
    const rightOff = off(rightH)
    return {
      height,
      left,
      leftHeads,
      mid: mid.map((m) => ({ ...m, y: m.y + midOff })),
      midHeads: midHeads.map((h) => ({ ...h, y: h.y + midOff })),
      right: right.map((r) => ({ ...r, y: r.y + rightOff })),
      rightHeads: rightHeads.map((h) => ({ ...h, y: h.y + rightOff })),
    }
  }, [people, data.roles, data.scopes, t, tt])

  const midX = Math.round((width - MID_W) / 2)
  const rightX = width - RIGHT_W

  // ── Focus → highlighted grants ───────────────────────────────────────────
  const focus = hover ?? selected
  const lit = useMemo(() => {
    if (!focus) return null
    let gs: MapGrant[] = []
    if (focus.kind === 'person') gs = grants.filter((g) => g.userId === focus.id)
    else if (focus.kind === 'role') gs = grants.filter((g) => g.role === focus.id)
    else {
      const s = data.scopes.find((x) => x.key === focus.id)
      if (s) {
        const c = coverage(s, view)
        gs = [...c.direct, ...c.fromOrg, ...c.fromProduct, ...c.within]
      }
    }
    return {
      grants: new Set(gs.map((g) => g.id)),
      people: new Set(gs.map((g) => g.userId)),
      roles: new Set(gs.map((g) => g.role)),
      scopes: new Set([...gs.map((g) => g.scope), ...(focus.kind === 'scope' ? [focus.id] : [])]),
    }
  }, [focus, grants, data.scopes, view])

  // ── Edges (deduplicated) ─────────────────────────────────────────────────
  const edges = useMemo(() => {
    const personY = new Map(layout.left.map((p) => [p.item.id, p.y]))
    const roleY = new Map(layout.mid.map((r) => [r.item.key, r.y]))
    const scopeY = new Map(layout.right.map((s) => [s.item.key, s.y]))
    const scopeDepth = new Map(data.scopes.map((s) => [s.key, s.depth]))
    const a = new Map<string, { x1: number; y1: number; x2: number; y2: number; ids: string[]; soon: boolean }>()
    const add = (key: string, x1: number, y1: number, x2: number, y2: number, g: MapGrant) => {
      const e = a.get(key) ?? { x1, y1, x2, y2, ids: [], soon: false }
      e.ids.push(g.id)
      e.soon ||= g.days !== null
      a.set(key, e)
    }
    for (const g of grants) {
      const py = personY.get(g.userId)
      const ry = roleY.get(g.role)
      const sy = scopeY.get(g.scope)
      if (py === undefined || ry === undefined || sy === undefined) continue
      add(`p|${g.userId}|${g.role}`, LEFT_W, py, midX, ry, g)
      add(`s|${g.role}|${g.scope}`, midX + MID_W, ry, rightX + (scopeDepth.get(g.scope) ?? 0) * INDENT, sy, g)
    }
    return [...a.entries()]
  }, [grants, layout, data.scopes, midX, rightX])

  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = (x2 - x1) * 0.5
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`
  }
  const dim = (on: boolean) => (lit && !on ? 'opacity-30' : 'opacity-100')

  const toggleGroup = (g: MapGroup) =>
    setHidden((h) => {
      const n = new Set(h)
      if (n.has(g)) n.delete(g)
      else n.add(g)
      return n
    })
  const select = (f: NonNullable<Focus>) => setSelected((s) => (s && s.kind === f.kind && s.id === f.id ? null : f))

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col overflow-hidden card-surface">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="relative w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search')}
              aria-label={t('search')}
              className="h-8 w-full rounded-control border border-border bg-surface pr-2 pl-8 text-[13px] outline-none placeholder:text-subtle focus:border-accent focus:ring-3 focus:ring-accent/15"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t('filter')}>
            {GROUPS.map((g) => {
              const on = !hidden.has(g)
              const n = data.people.filter((p) => p.group === g).length
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleGroup(g)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors',
                    on ? 'border-border bg-surface text-fg shadow-xs' : 'border-dashed border-border text-subtle',
                  )}
                >
                  {t(`groups.${g}`)}
                  <span className="text-subtle tabular-nums">{n}</span>
                </button>
              )
            })}
          </div>
          <div className="ml-auto flex items-center gap-3 text-caption text-muted">
            <span className="flex items-center gap-1.5">
              <svg width="22" height="6" aria-hidden>
                <line x1="0" y1="3" x2="22" y2="3" stroke="var(--color-strong)" strokeWidth="1.5" />
              </svg>
              {t('legendGrant')}
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="22" height="6" aria-hidden>
                <line
                  x1="0"
                  y1="3"
                  x2="22"
                  y2="3"
                  stroke="var(--color-warning)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </svg>
              {t('legendExpiring')}
            </span>
          </div>
        </div>

        {/* Column titles */}
        <div className="relative h-9 border-b border-border bg-surface-2/50 text-label font-medium tracking-wide text-subtle uppercase">
          <span className="absolute top-1/2 -translate-y-1/2 pl-4" style={{ left: 0 }}>
            {t('columns.people')}
          </span>
          <span className="absolute top-1/2 -translate-y-1/2" style={{ left: midX + 16 }}>
            {t('columns.roles')}
          </span>
          <span className="absolute top-1/2 -translate-y-1/2" style={{ left: rightX + 16 }}>
            {t('columns.scopes')}
          </span>
        </div>

        <div ref={wrap} className="relative overflow-x-auto px-4 py-5" onMouseLeave={() => setHover(null)}>
          <div className="relative" style={{ height: layout.height, width }}>
            {/* Edges */}
            <svg className="pointer-events-none absolute inset-0" width={width} height={layout.height} aria-hidden>
              {edges.map(([key, e], i) => {
                const on = !!lit && e.ids.some((id) => lit.grants.has(id))
                return (
                  <motion.path
                    key={key}
                    d={curve(e.x1, e.y1, e.x2, e.y2)}
                    fill="none"
                    stroke={on ? 'var(--color-accent)' : e.soon ? 'var(--color-warning)' : 'var(--color-strong)'}
                    strokeWidth={on ? 2 : 1.25}
                    strokeDasharray={e.soon ? '4 3' : undefined}
                    strokeLinecap="round"
                    initial={reduce ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: lit ? (on ? 1 : 0.12) : e.soon ? 0.9 : 0.55 }}
                    transition={{
                      pathLength: { duration: 0.7, delay: Math.min(i * 0.006, 0.5), ease: [0.22, 1, 0.36, 1] },
                      opacity: { duration: 0.18 },
                    }}
                  />
                )
              })}
            </svg>

            {/* Left: people */}
            {layout.leftHeads.map((h) => (
              <ColumnHead key={`lh-${h.label}`} y={h.y} x={0} w={LEFT_W} label={h.label} count={h.count} />
            ))}
            {layout.left.map(({ item: p, y }) => {
              const on = !lit || lit.people.has(p.id)
              const sel = selected?.kind === 'person' && selected.id === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onMouseEnter={() => setHover({ kind: 'person', id: p.id })}
                  onFocus={() => setHover({ kind: 'person', id: p.id })}
                  onBlur={() => setHover(null)}
                  onClick={() => select({ kind: 'person', id: p.id })}
                  aria-pressed={sel}
                  className={cn(
                    'absolute flex items-center gap-2 rounded-control border px-2 text-left transition-[opacity,background-color,border-color] duration-150',
                    sel ? 'border-accent bg-accent-soft' : 'border-transparent hover:border-border hover:bg-surface-2',
                    dim(on),
                  )}
                  style={{ top: y - 15, left: 0, width: LEFT_W, height: 30 }}
                >
                  <Avatar name={p.name} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-[13px] font-medium text-fg">{p.name}</span>
                    <span className="truncate text-[11px] text-subtle">{p.sub}</span>
                  </span>
                  {p.expiringDays !== null && (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-warning-soft px-1.5 text-[10px] font-medium text-warning tabular-nums"
                      title={tt('members.expiresIn', { n: p.expiringDays })}
                    >
                      <Clock className="size-2.5" aria-hidden />
                      {t('daysShort', { n: p.expiringDays })}
                    </span>
                  )}
                  <span
                    aria-hidden
                    className="absolute top-1/2 -right-[3px] size-1.5 -translate-y-1/2 rounded-full bg-strong"
                  />
                </button>
              )
            })}

            {/* Middle: roles */}
            {layout.midHeads.map((h) => (
              <ColumnHead key={`mh-${h.label}`} y={h.y} x={midX} w={MID_W} label={h.label} />
            ))}
            {layout.mid.map(({ item: r, y }) => {
              const on = !lit || lit.roles.has(r.key)
              const sel = selected?.kind === 'role' && selected.id === r.key
              const n = new Set(grants.filter((g) => g.role === r.key).map((g) => g.userId)).size
              return (
                <button
                  key={r.key}
                  type="button"
                  onMouseEnter={() => setHover({ kind: 'role', id: r.key })}
                  onFocus={() => setHover({ kind: 'role', id: r.key })}
                  onBlur={() => setHover(null)}
                  onClick={() => select({ kind: 'role', id: r.key })}
                  aria-pressed={sel}
                  title={r.description}
                  className={cn(
                    'absolute flex items-center gap-2 rounded-full border bg-surface px-3 text-left shadow-xs transition-[opacity,border-color,box-shadow] duration-150',
                    sel ? 'border-accent ring-3 ring-accent/15' : 'border-border hover:border-strong',
                    dim(on),
                  )}
                  style={{ top: y - 14, left: midX, width: MID_W, height: 28 }}
                >
                  <span className={cn('size-1.5 shrink-0 rounded-full', SIDE_DOT[r.side])} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-fg">{r.label}</span>
                  <span className="text-[11px] text-subtle tabular-nums">{n}</span>
                </button>
              )
            })}

            {/* Right: scope tree */}
            {layout.rightHeads.map((h) => (
              <ColumnHead key={`rh-${h.label}`} y={h.y} x={rightX} w={RIGHT_W} label={h.label} />
            ))}
            <TreeGuides layout={layout.right} x={rightX} />
            {layout.right.map(({ item: s, y }) => {
              const Icon = SCOPE_ICON[s.type]
              const on = !lit || lit.scopes.has(s.key)
              const sel = selected?.kind === 'scope' && selected.id === s.key
              const x = rightX + s.depth * INDENT
              return (
                <button
                  key={s.key}
                  type="button"
                  onMouseEnter={() => setHover({ kind: 'scope', id: s.key })}
                  onFocus={() => setHover({ kind: 'scope', id: s.key })}
                  onBlur={() => setHover(null)}
                  onClick={() => select({ kind: 'scope', id: s.key })}
                  aria-pressed={sel}
                  className={cn(
                    'absolute flex items-center gap-2 rounded-control border px-2 text-left transition-[opacity,background-color,border-color] duration-150',
                    sel ? 'border-accent bg-accent-soft' : 'border-transparent hover:border-border hover:bg-surface-2',
                    s.depth === 0 && !sel && 'border-border bg-surface shadow-xs',
                    dim(on),
                  )}
                  style={{ top: y - 14, left: x, width: RIGHT_W - s.depth * INDENT, height: 28 }}
                >
                  <span
                    aria-hidden
                    className="absolute top-1/2 -left-[3px] size-1.5 -translate-y-1/2 rounded-full bg-strong"
                  />
                  <Icon className={cn('size-3.5 shrink-0', s.depth === 0 ? 'text-accent' : 'text-muted')} aria-hidden />
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate text-[12.5px] text-fg',
                      s.type === 'passport' && 'font-mono text-[11.5px]',
                      s.depth < 2 && 'font-medium',
                    )}
                  >
                    {s.label}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <Inspector data={view} focus={selected ?? hover} pinned={!!selected} onClear={() => setSelected(null)} />
    </div>
  )
}

function ColumnHead({ y, x, w, label, count }: { y: number; x: number; w: number; label: string; count?: number }) {
  return (
    <div
      className="absolute flex items-center gap-1.5 px-2 text-[11px] font-semibold tracking-wide text-subtle uppercase"
      style={{ top: y + 6, left: x, width: w, height: 18 }}
    >
      {label}
      {count !== undefined && <span className="font-normal tabular-nums">{count}</span>}
    </div>
  )
}

/** Faint vertical guides that make the scope column read as a tree. */
function TreeGuides({ layout, x }: { layout: Placed<MapScope>[]; x: number }) {
  const lines: { x: number; y1: number; y2: number }[] = []
  for (const p of layout) {
    const kids = layout.filter((c) => c.item.parent === p.item.key && c.item.section === p.item.section)
    const last = kids[kids.length - 1]
    if (last) lines.push({ x: x + p.item.depth * INDENT + 9, y1: p.y + 10, y2: last.y })
  }
  return (
    <svg className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      {lines.map((l, i) => (
        <line key={i} x1={l.x} y1={l.y1} x2={l.x} y2={l.y2} stroke="var(--color-border)" strokeWidth={1} />
      ))}
    </svg>
  )
}

function Inspector({
  data,
  focus,
  pinned,
  onClear,
}: {
  data: AccessMapData
  focus: Focus
  pinned: boolean
  onClear: () => void
}) {
  const t = useTranslations('access.map')
  const tt = useTranslations('team')
  const roleLabel = (k: string) => data.roles.find((r) => r.key === k)?.label ?? k
  const scopeOf = (k: string) => data.scopes.find((s) => s.key === k)
  const personOf = (id: string) => data.people.find((p) => p.id === id)

  const GrantLine = ({ g, showPerson }: { g: MapGrant; showPerson: boolean }) => {
    const p = personOf(g.userId)
    const s = scopeOf(g.scope)
    return (
      <li className="flex items-start gap-2.5 py-2">
        {showPerson && p ? <Avatar name={p.name} size="sm" /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {showPerson && p && <span className="truncate text-[13px] font-medium">{p.name}</span>}
          <span className="truncate text-caption text-muted">
            <span className="text-fg">{roleLabel(g.role)}</span>
            {s && s.type !== 'org' ? ` · ${s.label}` : ` · ${tt('scope.org')}`}
          </span>
          <span className="text-[11px] text-subtle">
            {g.until ? tt('members.until', { date: g.until }) : tt('members.noExpiry')}
            {g.by ? ` · ${t('grantedBy', { name: g.by })}` : ''}
          </span>
        </div>
        {g.days !== null && (
          <Badge tone="warning" icon={Clock}>
            {t('daysShort', { n: g.days })}
          </Badge>
        )}
      </li>
    )
  }

  const shell = (title: React.ReactNode, sub: React.ReactNode, body: React.ReactNode, footer?: React.ReactNode) => (
    <aside className="flex flex-col self-start overflow-hidden card-surface xl:sticky xl:top-6">
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="min-w-0">
          <h3 className="heading-sm text-fg">{title}</h3>
          <p className="mt-0.5 text-caption text-muted">{sub}</p>
        </div>
        {pinned && (
          <button
            type="button"
            onClick={onClear}
            aria-label={t('clear')}
            className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </header>
      <div className="max-h-[560px] overflow-y-auto px-5 py-3">{body}</div>
      {footer ? <footer className="border-t border-border bg-surface-2/50 px-5 py-3">{footer}</footer> : null}
    </aside>
  )

  if (!focus) {
    return shell(
      t('inspector.title'),
      t('inspector.hint'),
      <div className="flex flex-col gap-4 py-2">
        <div className="flex items-start gap-3 text-caption text-muted">
          <MousePointerClick className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span>{t('inspector.howTo')}</span>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {(
            [
              ['people', data.people.length],
              ['roles', data.roles.length],
              ['grants', data.grants.length],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-control border border-border bg-surface-2/60 px-2 py-2.5">
              <dd className="text-lg font-semibold text-fg tabular-nums">{v}</dd>
              <dt className="text-[11px] text-muted">{t(`inspector.stats.${k}`)}</dt>
            </div>
          ))}
        </dl>
      </div>,
    )
  }

  if (focus.kind === 'person') {
    const p = personOf(focus.id)
    if (!p) return null
    const gs = data.grants.filter((g) => g.userId === p.id)
    return shell(
      <span className="flex items-center gap-2">
        <Avatar name={p.name} size="sm" />
        {p.name}
      </span>,
      `${t(`groups.${p.group}`)} · ${p.sub}`,
      gs.length ? (
        <ul className="divide-y divide-border">
          {gs.map((g) => (
            <GrantLine key={g.id} g={g} showPerson={false} />
          ))}
        </ul>
      ) : (
        <p className="py-3 text-caption text-muted">{tt('members.noRoles')}</p>
      ),
      <div className="flex items-center gap-4 text-caption font-medium">
        <Link href={`/console/team/${p.id}`} className="text-accent hover:underline">
          {t('openProfile')}
        </Link>
        <Link
          href={`/console/access?tab=explain&user=${p.id}`}
          className="inline-flex items-center gap-1 text-accent hover:underline"
        >
          <ScanSearch className="size-3.5" aria-hidden />
          {t('explain')}
        </Link>
      </div>,
    )
  }

  if (focus.kind === 'role') {
    const r = data.roles.find((x) => x.key === focus.id)
    if (!r) return null
    const gs = data.grants.filter((g) => g.role === r.key)
    return shell(
      r.label,
      r.description,
      <ul className="divide-y divide-border">
        {gs.map((g) => (
          <GrantLine key={g.id} g={g} showPerson />
        ))}
      </ul>,
    )
  }

  const s = scopeOf(focus.id)
  if (!s) return null
  const c = coverage(s, data)
  const total = new Set([...c.direct, ...c.fromOrg, ...c.fromProduct].map((g) => g.userId)).size
  const section = (title: string, hint: string, gs: MapGrant[]) =>
    gs.length ? (
      <section className="py-2">
        <h4 className="text-[11px] font-semibold tracking-wide text-subtle uppercase">{title}</h4>
        <p className="text-[11px] text-subtle">{hint}</p>
        <ul className="divide-y divide-border">
          {gs.map((g) => (
            <GrantLine key={g.id} g={g} showPerson />
          ))}
        </ul>
      </section>
    ) : null
  return shell(
    s.label,
    t('scopeSummary', { n: total, type: tt(`scopeTypes.${s.type}`) }),
    <div className="flex flex-col divide-y divide-border">
      {section(t('why.direct'), t('why.directHint'), c.direct)}
      {section(t('why.fromOrg'), t('why.fromOrgHint'), c.fromOrg)}
      {section(t('why.fromProduct', { name: c.fromProductLabel }), t('why.fromProductHint'), c.fromProduct)}
      {section(t('why.within'), t('why.withinHint'), c.within)}
      {total === 0 && c.within.length === 0 && <p className="py-3 text-caption text-muted">{t('why.nobody')}</p>}
    </div>,
  )
}
