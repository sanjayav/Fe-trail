'use client'

import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Keyboard,
  Landmark,
  Lightbulb,
  Mail,
  MessageSquare,
  Network,
  PlayCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Route as RouteIcon,
  type LucideIcon,
} from 'lucide-react'
import { motion } from 'motion/react'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Kbd } from '@/components/ui/misc'
import { Sheet } from '@/components/ui/overlay'
import { GLOSSARY_BY_KEY, GLOSSARY_CATEGORIES, searchGlossary, type GlossaryCategory } from '@/domain/glossary'
import { toursFor, type TourId } from '@/domain/tours'
import { cn } from '@/lib/cn'
import { tipsFor } from './route-tips'
import {
  closeGuide,
  openGuide,
  resetTourProgress,
  setGlossaryQuery,
  setPanelTab,
  startTour,
  useGuide,
  type PanelTab,
} from './store'
import type { GuideContext } from './use-guide-context'

/** Support address for the guide footer; the links are hidden until it is configured. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null

export const TOUR_ICON: Record<TourId, LucideIcon> = {
  welcome: Compass,
  productToPassport: RouteIcon,
  supplierCollab: Network,
  rolesAccess: ShieldCheck,
  cbam: Landmark,
  supplierWelcome: Compass,
}

const TABS: { key: PanelTab; icon: LucideIcon }[] = [
  { key: 'page', icon: Lightbulb },
  { key: 'tours', icon: PlayCircle },
  { key: 'glossary', icon: BookOpen },
  { key: 'shortcuts', icon: Keyboard },
]

/** Right-side "Fe Trail Guide / 使用指南" sheet. Rendered once by the guide host. */
export function GuidePanel({ ctx }: { ctx: GuideContext | null }) {
  const t = useTranslations('guide')
  const open = useGuide((s) => s.panelOpen)
  const tab = useGuide((s) => s.panelTab)
  const tabsId = useId()

  const onTabKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = TABS.findIndex((x) => x.key === tab)
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
    if (next) {
      setPanelTab(next.key)
      requestAnimationFrame(() => document.getElementById(`${tabsId}-${next.key}`)?.focus())
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? openGuide() : closeGuide())}
      title={
        <span className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-[6px] bg-accent text-accent-fg">
            <Sparkles className="size-3.5" aria-hidden />
          </span>
          {t('panel.title')}
        </span>
      }
      description={t('panel.description')}
      footer={
        CONTACT_EMAIL ? (
          <div className="flex w-full items-center justify-between gap-3 text-label text-subtle">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="inline-flex items-center gap-1.5 rounded-control transition-colors hover:text-fg"
            >
              <Mail className="size-3.5" aria-hidden />
              {t('panel.contact')}
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('panel.feedbackSubject'))}`}
              className="inline-flex items-center gap-1.5 rounded-control transition-colors hover:text-fg"
            >
              <MessageSquare className="size-3.5" aria-hidden />
              {t('panel.feedback')}
            </a>
          </div>
        ) : undefined
      }
    >
      <div
        role="tablist"
        aria-label={t('panel.title')}
        onKeyDown={onTabKey}
        className="-mt-1 mb-5 grid grid-cols-4 gap-1 rounded-control border border-border bg-surface-2/70 p-1"
      >
        {TABS.map(({ key, icon: Icon }) => {
          const active = key === tab
          return (
            <button
              key={key}
              id={`${tabsId}-${key}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`${tabsId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => setPanelTab(key)}
              className={cn(
                'relative flex h-8 items-center justify-center gap-1.5 rounded-[6px] text-label font-medium transition-colors',
                active ? 'text-fg' : 'text-subtle hover:text-fg',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="guide-tab"
                  className="absolute inset-0 rounded-[6px] bg-surface shadow-sm ring-1 ring-border"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              ) : null}
              <Icon className="relative size-3.5" aria-hidden />
              <span className="relative">{t(`panel.tabs.${key}`)}</span>
            </button>
          )
        })}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`}>
        {tab === 'page' ? <PageTab ctx={ctx} /> : null}
        {tab === 'tours' ? <ToursTab ctx={ctx} /> : null}
        {tab === 'glossary' ? <GlossaryTab /> : null}
        {tab === 'shortcuts' ? <ShortcutsTab /> : null}
      </div>
    </Sheet>
  )
}

// ─── This page ────────────────────────────────────────────────────────────────
function PageTab({ ctx }: { ctx: GuideContext | null }) {
  const t = useTranslations('guide')
  const locale = useLocale()
  const pathname = usePathname() ?? ''
  const tips = tipsFor(pathname)
  const raw = t.raw(`tips.${tips.key}.items`) as unknown
  const items = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  const tour = tips.tour && ctx && toursFor(ctx.surface).some((x) => x.id === tips.tour) ? tips.tour : null
  const done = useGuide((s) => s.done)

  return (
    <div className="flex flex-col gap-6">
      <section>
        <p className="eyebrow">{t('page.eyebrow')}</p>
        <h3 className="mt-1.5 heading-md text-fg">{t(`tips.${tips.key}.title`)}</h3>
        <ol className="mt-4 flex flex-col gap-2.5">
          {items.map((tip, i) => (
            <motion.li
              key={tip}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.25 }}
              className="flex gap-3 rounded-card border border-border bg-surface p-3.5 shadow-xs"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-label font-medium text-accent tabular-nums">
                {i + 1}
              </span>
              <p className="text-caption text-fg">{tip}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      {tour ? (
        <section>
          <p className="eyebrow">{t('page.recommended')}</p>
          <TourCard id={tour} done={done.includes(tour)} className="mt-2.5" />
        </section>
      ) : null}

      {tips.terms.length ? (
        <section>
          <p className="eyebrow">{t('page.terms')}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {tips.terms.map((k) => {
              const g = GLOSSARY_BY_KEY[k]
              if (!g) return null
              const label = locale === 'zh-CN' ? g.termZh : g.term
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => openGuide('glossary', label)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-label text-muted transition-colors hover:border-strong hover:text-fg"
                >
                  <BookOpen className="size-3" aria-hidden />
                  {label}
                </button>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

// ─── Tours ────────────────────────────────────────────────────────────────────
function ToursTab({ ctx }: { ctx: GuideContext | null }) {
  const t = useTranslations('guide')
  const done = useGuide((s) => s.done)
  const tours = toursFor(ctx?.surface ?? 'console')
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-muted">{t('toursTab.intro')}</p>
      {tours.map((tour, i) => (
        <motion.div
          key={tour.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04, duration: 0.25 }}
        >
          <TourCard id={tour.id} done={done.includes(tour.id)} />
        </motion.div>
      ))}
      <div className="mt-1 flex items-center justify-between text-label text-subtle">
        <span>
          {t('toursTab.progress', {
            done: done.filter((d) => tours.some((x) => x.id === d)).length,
            total: tours.length,
          })}
        </span>
        {done.length ? (
          <button
            type="button"
            onClick={resetTourProgress}
            className="inline-flex items-center gap-1 rounded-control transition-colors hover:text-fg"
          >
            <RotateCcw className="size-3" aria-hidden />
            {t('toursTab.reset')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function TourCard({ id, done, className }: { id: TourId; done: boolean; className?: string }) {
  const t = useTranslations('guide')
  const Icon = TOUR_ICON[id]
  const tour = toursFor('console')
    .concat(toursFor('portal'))
    .find((x) => x.id === id)
  if (!tour) return null
  return (
    <button
      type="button"
      onClick={() => startTour(id)}
      className={cn(
        'group flex w-full items-center gap-3.5 rounded-card border border-border bg-surface p-3.5 text-left shadow-xs transition-[border-color,box-shadow,background-color] duration-150',
        'hover:border-strong hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <span className="relative grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-accent ring-1 ring-border">
        <Icon className="size-[18px]" aria-hidden />
        {done ? (
          <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-success text-surface ring-2 ring-surface">
            <Check className="size-2.5" strokeWidth={3} aria-hidden />
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block heading-sm text-fg">{t(`tours.${id}.title`)}</span>
        <span className="mt-0.5 block text-label text-muted">{t(`tours.${id}.description`)}</span>
        <span className="mt-1.5 block text-label text-subtle tabular-nums">
          {t('toursTab.meta', { steps: tour.steps.length, minutes: tour.minutes })}
          {done ? ` · ${t('toursTab.done')}` : ''}
        </span>
      </span>
      <span className="grid size-7 shrink-0 place-items-center rounded-full text-subtle transition-[color,background-color,transform] group-hover:translate-x-0.5 group-hover:bg-accent-soft group-hover:text-accent">
        <ArrowRight className="size-4" aria-hidden />
      </span>
      <span className="sr-only">{done ? t('toursTab.restart') : t('toursTab.start')}</span>
    </button>
  )
}

// ─── Glossary ─────────────────────────────────────────────────────────────────
function GlossaryTab() {
  const t = useTranslations('guide')
  const locale = useLocale()
  const zh = locale === 'zh-CN'
  const query = useGuide((s) => s.glossaryQuery)
  const [cat, setCat] = useState<GlossaryCategory | 'all'>('all')
  const results = useMemo(() => searchGlossary(query).filter((g) => cat === 'all' || g.category === cat), [query, cat])

  return (
    <div className="flex flex-col gap-4">
      <label className="relative block">
        <span className="sr-only">{t('glossary.search')}</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setGlossaryQuery(e.target.value)}
          placeholder={t('glossary.placeholder')}
          data-autofocus
          className="h-9 w-full rounded-control border border-border bg-surface pr-3 pl-9 text-sm text-fg shadow-xs transition-colors outline-none placeholder:text-subtle focus:border-accent focus:ring-2 focus:ring-ring/40"
        />
      </label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('glossary.categories')}>
        {(['all', ...GLOSSARY_CATEGORIES.map((c) => c.key)] as const).map((k) => {
          const active = k === cat
          const label =
            k === 'all' ? t('glossary.all') : (GLOSSARY_CATEGORIES.find((c) => c.key === k)?.[zh ? 'zh' : 'en'] ?? k)
          return (
            <button
              key={k}
              type="button"
              aria-pressed={active}
              onClick={() => setCat(k)}
              className={cn(
                'h-7 rounded-full border px-2.5 text-label transition-colors',
                active
                  ? 'border-accent/40 bg-accent-soft font-medium text-accent'
                  : 'border-border bg-surface text-muted hover:border-strong hover:text-fg',
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
      <p className="text-label text-subtle" aria-live="polite">
        {t('glossary.count', { count: results.length })}
      </p>
      {results.length === 0 ? (
        <div className="rounded-card border border-dashed border-border px-4 py-8 text-center">
          <p className="heading-sm text-fg">{t('glossary.empty')}</p>
          <p className="mt-1 text-caption text-muted">{t('glossary.emptyHint')}</p>
        </div>
      ) : (
        <dl className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
          {results.map((g) => (
            <div key={g.key} className="px-4 py-3.5">
              <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="heading-sm text-fg">{zh ? g.termZh : g.term}</span>
                {g.abbr ? (
                  <span className="rounded-[4px] bg-accent-soft px-1.5 py-px font-mono text-[11px] text-accent">
                    {g.abbr}
                  </span>
                ) : null}
                <span className="text-label text-subtle" lang={zh ? 'en' : 'zh-CN'}>
                  {zh ? g.term : g.termZh}
                </span>
              </dt>
              <dd className="mt-1 text-caption text-muted">{zh ? g.defZh : g.def}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

// ─── Shortcuts ────────────────────────────────────────────────────────────────
function ShortcutsTab() {
  const t = useTranslations('guide.shortcuts')
  const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
  const rows: { keys: string[]; label: string }[] = [
    { keys: [mod, 'K'], label: t('palette') },
    { keys: ['?'], label: t('guide') },
    { keys: ['↑', '↓'], label: t('move') },
    { keys: ['↵'], label: t('open') },
    { keys: ['←', '→'], label: t('tourSteps') },
    { keys: ['Esc'], label: t('close') },
    { keys: ['⌫'], label: t('back') },
  ]
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <span className="text-caption text-fg">{r.label}</span>
            <span className="flex items-center gap-1">
              {r.keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-label text-subtle">{t('hint')}</p>
    </div>
  )
}
