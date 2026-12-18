'use client'

import { Command } from 'cmdk'
import {
  BookOpen,
  Bot,
  ChevronLeft,
  Clock,
  CornerDownLeft,
  FileCheck2,
  FilePlus2,
  Flame,
  Languages,
  ListChecks,
  Loader2,
  Moon,
  Package,
  PlayCircle,
  Search,
  Send,
  Sparkles,
  Sun,
  Truck,
  UserPlus,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { setTheme, useTheme } from '@/components/shell/theme-toggle'
import { Kbd } from '@/components/ui/misc'
import { useFocusTrap, useMounted } from '@/components/ui/use-focus-trap'
import { toursFor, type TourId } from '@/domain/tours'
import { cn } from '@/lib/cn'
import { setLocaleAction } from '@/server/auth/actions'
import type { QuickActionKey, SearchHit, SearchKind } from '@/server/services/guide'
import { waitForAnchor } from './dom'
import { GuideHost } from './guide-host'
import { TOUR_ICON } from './guide-panel'
import {
  STORAGE,
  closePalette,
  openGuide,
  openPalette,
  readJson,
  startTour,
  togglePalette,
  useGuide,
  writeJson,
} from './store'
import { allowedNavItems, quickActionHref, useGuideContext, useSurface, type GuideSurface } from './use-guide-context'

/** Window event other components can dispatch to open the palette. */
export const OPEN_PALETTE_EVENT = 'fe-trail:command-palette'

// ─── Mod key (⌘ on Apple platforms, Ctrl elsewhere) ─────────────────────────
const noop = () => () => {}
export function useModKey(): string {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? '⌘' : 'Ctrl'),
    () => '⌘',
  )
}

/** Global ⌘K / Ctrl+K command palette. Zero props; mounts the guide host too. */
export function CommandPalette() {
  const surface = useSurface()
  const open = useGuide((s) => s.paletteOpen)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        togglePalette()
      }
    }
    const onOpen = () => openPalette()
    document.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen)
    }
  }, [])

  const mounted = useMounted()
  if (!surface) return null
  return (
    <>
      <GuideHost />
      {mounted
        ? createPortal(
            <AnimatePresence>{open ? <PaletteDialog surface={surface} /> : null}</AnimatePresence>,
            document.body,
          )
        : null}
    </>
  )
}

/** Optional top-bar search field that opens the palette (data-tour="topbar-search"). */
export function CommandPaletteTrigger({ className }: { className?: string }) {
  const t = useTranslations('guide.palette')
  const mod = useModKey()
  return (
    <button
      type="button"
      data-tour="topbar-search"
      onClick={() => openPalette()}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
      className={cn(
        'group flex h-8 items-center gap-2 rounded-control border border-border bg-surface-2/60 pr-1.5 pl-2.5 text-[13px] text-subtle transition-colors',
        'hover:border-strong hover:bg-surface hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <Search className="size-3.5" aria-hidden />
      <span className="hidden min-w-28 text-left md:inline">{t('trigger')}</span>
      <span className="ml-auto hidden items-center gap-0.5 sm:flex" aria-hidden>
        <Kbd>{mod}</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  )
}

// ─── Dialog ──────────────────────────────────────────────────────────────────
interface Entry {
  id: string
  group: string
  label: string
  sub?: string | null
  code?: string | null
  icon: LucideIcon
  keywords?: string
  hint?: ReactNode
  run: () => void
}

interface RecentItem {
  href: string
  title: string
  kind: SearchKind | 'nav'
  code: string | null
}

const KIND_ICON: Record<SearchKind, LucideIcon> = {
  passport: FileCheck2,
  unit: Flame,
  product: Package,
  supplier: Truck,
  member: UserRound,
  task: ListChecks,
}
const KIND_ORDER: SearchKind[] = ['passport', 'unit', 'product', 'supplier', 'member', 'task']

const ACTION_ICON: Record<QuickActionKey, LucideIcon> = {
  newPassport: FilePlus2,
  inviteSupplier: Truck,
  newRequest: Send,
  runCopilot: Bot,
  inviteMember: UserPlus,
}

/** Header action that opens the sheet once the page loads (PageHeader tourId first). */
const ACTION_TRIGGER: Partial<Record<QuickActionKey, string[]>> = {
  inviteSupplier: [
    '[data-tour="suppliers-actions"] button',
    '[data-tour="sub-suppliers-actions"] button',
    'main header .shrink-0 button',
  ],
  newRequest: ['[data-tour="tasks-actions"] button', 'main header .shrink-0 button'],
  inviteMember: ['[data-tour="team-actions"] button', 'main header .shrink-0 button'],
}

function matches(e: Entry, q: string): boolean {
  if (!q) return true
  const hay = `${e.label} ${e.sub ?? ''} ${e.code ?? ''} ${e.keywords ?? ''}`.toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((tok) => hay.includes(tok))
}

function PaletteDialog({ surface }: { surface: GuideSurface }) {
  const t = useTranslations('guide.palette')
  const tg = useTranslations('guide')
  const tShell = useTranslations('shell')
  const tStatus = useTranslations('common.status')
  const tKinds = useTranslations('common.traceKinds')
  const locale = useLocale()
  const router = useRouter()
  const theme = useTheme()
  const ctx = useGuideContext()
  const mod = useModKey()
  const [, startTransition] = useTransition()

  const ref = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState<'root' | 'tours'>('root')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [loading, setLoading] = useState(false)
  const [recent, setRecent] = useState<RecentItem[]>([])
  const [selected, setSelected] = useState('')
  useFocusTrap(ref, true, closePalette)

  useEffect(() => {
    const raw = readJson(STORAGE.recent(surface))
    if (Array.isArray(raw))
      setRecent(raw.filter((r): r is RecentItem => !!r && typeof r === 'object' && 'href' in r).slice(0, 5))
  }, [surface])

  // live search (debounced, abortable)
  const q = query.trim()
  useEffect(() => {
    if (page !== 'root' || q.length < 1) {
      setHits([])
      setLoading(false)
      return
    }
    const ac = new AbortController()
    setLoading(true)
    const timer = window.setTimeout(() => {
      fetch(`/api/search?surface=${surface}&limit=5&q=${encodeURIComponent(q)}`, {
        signal: ac.signal,
        credentials: 'same-origin',
      })
        .then(async (r) => (r.ok ? ((await r.json()) as { hits: SearchHit[] }).hits : []))
        .then((h) => {
          if (!ac.signal.aborted) setHits(h)
        })
        .catch(() => {})
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false)
        })
    }, 160)
    return () => {
      ac.abort()
      window.clearTimeout(timer)
    }
  }, [q, page, surface])

  const remember = (item: RecentItem) => {
    const next = [item, ...recent.filter((r) => r.href !== item.href)].slice(0, 6)
    writeJson(STORAGE.recent(surface), next)
  }
  const go = (href: string, item?: RecentItem) => {
    if (item) remember(item)
    closePalette()
    router.push(href)
  }

  const entries = useMemo<Entry[]>(() => {
    if (!ctx) return []
    const list: Entry[] = []
    if (page === 'tours') {
      for (const tour of toursFor(ctx.surface)) {
        list.push({
          id: `tour-${tour.id}`,
          group: t('groups.tours'),
          label: tg(`tours.${tour.id}.title`),
          sub: tg(`tours.${tour.id}.description`),
          icon: TOUR_ICON[tour.id as TourId],
          hint: (
            <span className="text-label text-subtle tabular-nums">
              {tg('toursTab.minutes', { minutes: tour.minutes })}
            </span>
          ),
          run: () => startTour(tour.id),
        })
      }
      return list.filter((e) => matches(e, q))
    }

    // quick actions
    for (const key of ctx.actions) {
      const href = quickActionHref(ctx.surface, key)
      if (!href) continue
      list.push({
        id: `action-${key}`,
        group: t('groups.actions'),
        label: t(ctx.surface === 'portal' && key === 'inviteSupplier' ? 'actions.inviteSubSupplier' : `actions.${key}`),
        icon: ACTION_ICON[key],
        keywords: t(`actionKeywords.${key}`),
        hint: key === 'runCopilot' ? <BetaChip /> : null,
        run: () => {
          closePalette()
          router.push(href)
          const trigger = ACTION_TRIGGER[key]
          if (trigger) void waitForAnchor(trigger, { route: href, timeout: 6000 }).then((el) => el?.click())
        },
      })
    }

    // navigation (group label as subtitle only when the sidebar has several groups)
    const navItems = allowedNavItems(ctx)
    const multiGroup = new Set(navItems.map((n) => n.group)).size > 1
    for (const { group, item } of navItems) {
      const label = tShell(`nav.${item.key}`)
      list.push({
        id: `nav-${item.key}`,
        group: t('groups.navigation'),
        label,
        sub: multiGroup ? tShell(`nav.groups.${group}`) : null,
        icon: item.icon,
        keywords: item.key,
        hint: item.badge ? <BetaChip /> : null,
        run: () => go(item.href, { href: item.href, title: label, kind: 'nav', code: null }),
      })
    }

    // guide
    list.push(
      {
        id: 'guide-tour',
        group: t('groups.guide'),
        label: t('guide.tour'),
        icon: PlayCircle,
        keywords: t('guide.tourKeywords'),
        hint: <ChevronLeft className="size-3.5 rotate-180 text-subtle" aria-hidden />,
        run: () => {
          setQuery('')
          setPage('tours')
        },
      },
      {
        id: 'guide-panel',
        group: t('groups.guide'),
        label: t('guide.panel'),
        icon: Sparkles,
        keywords: t('guide.panelKeywords'),
        hint: <Kbd>?</Kbd>,
        run: () => openGuide('page'),
      },
      {
        id: 'guide-glossary',
        group: t('groups.guide'),
        label: q ? t('guide.glossaryFor', { q }) : t('guide.glossary'),
        icon: BookOpen,
        keywords: `${q} ${t('guide.glossaryKeywords')}`,
        run: () => openGuide('glossary', q),
      },
    )

    // preferences
    const nextLocale = locale === 'zh-CN' ? 'en' : 'zh-CN'
    list.push(
      {
        id: 'pref-locale',
        group: t('groups.preferences'),
        label: t('prefs.locale'),
        icon: Languages,
        keywords: 'language locale english chinese 语言 中文 英文',
        run: () => {
          closePalette()
          startTransition(async () => {
            await setLocaleAction(nextLocale)
            router.refresh()
          })
        },
      },
      {
        id: 'pref-theme',
        group: t('groups.preferences'),
        label: theme === 'dark' ? t('prefs.light') : t('prefs.dark'),
        icon: theme === 'dark' ? Sun : Moon,
        keywords: 'theme dark light 主题 深色 浅色',
        run: () => {
          setTheme(theme === 'dark' ? 'light' : 'dark')
          closePalette()
        },
      },
    )
    return list.filter((e) => matches(e, q))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` and `router` are stable for the dialog's life
  }, [ctx, page, q, locale, theme, t, tg, tShell])

  // group order: recent (empty query) → search hits → actions → navigation → guide → preferences
  const hitGroups = KIND_ORDER.map((kind) => ({ kind, items: hits.filter((h) => h.kind === kind) })).filter(
    (g) => g.items.length > 0,
  )
  const grouped = entries.reduce<Map<string, Entry[]>>((m, e) => {
    m.set(e.group, [...(m.get(e.group) ?? []), e])
    return m
  }, new Map())
  const showRecent = page === 'root' && !q && recent.length > 0

  // keep the first row selected as results stream in (cmdk doesn't re-select when unfiltered items change)
  const firstValue = showRecent
    ? `recent-${recent[0]?.href ?? ''}`
    : hitGroups[0]?.items[0]
      ? `${hitGroups[0].items[0].kind}-${hitGroups[0].items[0].id}`
      : (entries[0]?.id ?? '')
  useEffect(() => {
    setSelected(firstValue)
  }, [firstValue])

  const hitSub = (h: SearchHit): string | null => {
    if (h.kind === 'task' && h.subtitle) return tStatus(h.subtitle)
    if (h.kind === 'unit' && h.subtitle) return tKinds(h.subtitle)
    return h.subtitle
  }

  return (
    <div className="fixed inset-0 z-[80] flex justify-center px-4 pt-[12vh]">
      <motion.div
        className="absolute inset-0 bg-overlay backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={closePalette}
        aria-hidden
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t('label')}
        tabIndex={-1}
        className="relative flex h-fit max-h-[min(76vh,620px)] w-full max-w-[640px] flex-col overflow-hidden rounded-[14px] border border-border bg-surface/95 shadow-lg backdrop-blur-xl outline-none"
        initial={{ opacity: 0, scale: 0.97, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: -6, transition: { duration: 0.12 } }}
        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
      >
        <Command
          label={t('label')}
          shouldFilter={false}
          value={selected}
          onValueChange={setSelected}
          loop
          className="flex min-h-0 flex-1 flex-col"
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !query && page !== 'root') {
              e.preventDefault()
              setPage('root')
            }
          }}
        >
          <div className="flex items-center gap-3 border-b border-border px-4">
            {page === 'tours' ? (
              <button
                type="button"
                onClick={() => setPage('root')}
                className="-ml-1 flex h-6 shrink-0 items-center gap-1 rounded-[6px] bg-accent-soft px-1.5 text-label font-medium text-accent"
              >
                <ChevronLeft className="size-3" aria-hidden />
                {t('groups.tours')}
              </button>
            ) : (
              <Search className="size-[18px] shrink-0 text-subtle" aria-hidden />
            )}
            <Command.Input
              value={query}
              onValueChange={setQuery}
              data-autofocus
              placeholder={
                page === 'tours' ? t('placeholderTours') : t(surface === 'portal' ? 'placeholderPortal' : 'placeholder')
              }
              className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-subtle"
            />
            {loading ? (
              <Loader2 className="size-4 shrink-0 animate-spin text-subtle" aria-label={t('loading')} />
            ) : null}
            <Kbd className="shrink-0">Esc</Kbd>
          </div>

          <Command.List className="min-h-0 flex-1 scroll-py-2 overflow-y-auto overscroll-contain px-2 py-2">
            {!ctx ? (
              <Command.Loading>
                <div className="flex items-center justify-center gap-2 py-10 text-caption text-subtle">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {t('loading')}
                </div>
              </Command.Loading>
            ) : null}
            {ctx ? (
              <Command.Empty className="flex flex-col items-center gap-1 px-4 py-10 text-center">
                <span className="heading-sm text-fg">{loading ? t('searching') : t('empty')}</span>
                {!loading ? <span className="text-caption text-muted">{t('emptyHint')}</span> : null}
              </Command.Empty>
            ) : null}

            {showRecent ? (
              <Group heading={t('groups.recent')}>
                {recent.map((r) => (
                  <Item
                    key={`recent-${r.href}`}
                    value={`recent-${r.href}`}
                    icon={r.kind === 'nav' ? Clock : KIND_ICON[r.kind]}
                    label={r.title}
                    code={r.code}
                    onSelect={() => go(r.href, r)}
                  />
                ))}
              </Group>
            ) : null}

            {hitGroups.map((g) => (
              <Group key={g.kind} heading={t(`kinds.${g.kind}`)}>
                {g.items.map((h) => (
                  <Item
                    key={`${h.kind}-${h.id}`}
                    value={`${h.kind}-${h.id}`}
                    icon={KIND_ICON[h.kind]}
                    label={h.title}
                    sub={hitSub(h)}
                    code={h.code}
                    onSelect={() => go(h.href, { href: h.href, title: h.title, kind: h.kind, code: h.code })}
                  />
                ))}
              </Group>
            ))}

            {[...grouped.entries()].map(([heading, items]) => (
              <Group key={heading} heading={heading}>
                {items.map((e) => (
                  <Item
                    key={e.id}
                    value={e.id}
                    icon={e.icon}
                    label={e.label}
                    sub={e.sub}
                    code={e.code}
                    hint={e.hint}
                    onSelect={e.run}
                  />
                ))}
              </Group>
            ))}
          </Command.List>

          <footer className="flex items-center gap-4 border-t border-border bg-surface-2/50 px-4 py-2 text-label text-subtle">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t('footer.move')}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>
                <CornerDownLeft className="size-3" aria-hidden />
              </Kbd>
              {t('footer.open')}
            </span>
            {page !== 'root' ? (
              <span className="flex items-center gap-1.5">
                <Kbd>⌫</Kbd>
                {t('footer.back')}
              </span>
            ) : null}
            <span className="ml-auto flex items-center gap-1.5">
              <Kbd>{mod}</Kbd>
              <Kbd>K</Kbd>
              {t('footer.toggle')}
            </span>
          </footer>
        </Command>
      </motion.div>
    </div>
  )
}

function BetaChip() {
  return <span className="rounded-full bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent">Beta</span>
}

function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-[0.06em] [&_[cmdk-group-heading]]:text-subtle [&_[cmdk-group-heading]]:uppercase [&:not(:first-child)]:mt-1.5"
    >
      {children}
    </Command.Group>
  )
}

function Item({
  value,
  icon: Icon,
  label,
  sub,
  code,
  hint,
  onSelect,
}: {
  value: string
  icon: LucideIcon
  label: string
  sub?: string | null
  code?: string | null
  hint?: ReactNode
  onSelect: () => void
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className={cn(
        'group relative flex cursor-pointer items-center gap-3 rounded-[9px] px-2.5 text-[13px] text-fg outline-none select-none',
        sub ? 'h-12' : 'h-10',
        'data-[selected=true]:bg-surface-2 data-[selected=true]:shadow-[inset_0_0_0_1px_var(--border)]',
      )}
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-surface-2 text-muted ring-1 ring-border transition-colors group-data-[selected=true]:bg-accent-soft group-data-[selected=true]:text-accent group-data-[selected=true]:ring-accent/25">
        <Icon className="size-[15px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        {sub ? <span className="block truncate text-label text-subtle">{sub}</span> : null}
      </span>
      {code ? <span className="max-w-[40%] shrink-0 truncate font-mono text-[11px] text-subtle">{code}</span> : null}
      {hint ? <span className="shrink-0">{hint}</span> : null}
      <CornerDownLeft
        className="size-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-data-[selected=true]:opacity-100"
        aria-hidden
      />
    </Command.Item>
  )
}
