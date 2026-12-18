'use client'

import { Check, ChevronDown, Eye, LogOut } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/avatar'
import { useMounted } from '@/components/ui/use-focus-trap'
import { ROLE_BY_KEY } from '@/domain/roles'
import { cn } from '@/lib/cn'
import {
  exitPerspectiveAction,
  switchPerspectiveAction,
  type PersonaOption,
  type PerspectiveInfo,
} from '@/server/auth/perspective'
import type { MembershipKind, RoleKey } from '@/server/db/schema'
import { useSurface } from './use-guide-context'

type Persona = PersonaOption
type Perspective = PerspectiveInfo
interface PersonasResponse {
  currentUserId: string
  perspective: Perspective | null
  personas: Persona[]
}

type Side = 'producer' | 'supplyChain' | 'customer'
const sideOf = (k: MembershipKind): Side =>
  k === 'internal' ? 'producer' : k === 'customer' ? 'customer' : 'supplyChain'
const homeOf = (k: MembershipKind) => (k === 'internal' ? '/console' : '/portal')
const SIDES: Side[] = ['producer', 'supplyChain', 'customer']

/**
 * "View as" for demo workspaces: a top-bar pill listing the sample personas,
 * and a persistent floating bar while a persona is active. Renders nothing when
 * the workspace has no personas and no perspective is active.
 */
export function PerspectiveSwitcher({ className }: { className?: string }) {
  const t = useTranslations('guide.perspective')
  const locale = useLocale()
  const zh = locale === 'zh-CN'
  const surface = useSurface()
  const mounted = useMounted()
  const [data, setData] = useState<PersonasResponse | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pending, startTransition] = useTransition()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!surface) return
    let live = true
    fetch(`/api/guide/personas?surface=${surface}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => (r.ok ? ((await r.json()) as PersonasResponse) : null))
      .then((d) => {
        if (live) setData(d)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [surface])

  const personas = data?.personas ?? []
  const perspective = data?.perspective ?? null
  const current = perspective ? personas.find((p) => p.userId === data?.currentUserId) : undefined
  const roleLabel = (k: RoleKey) => {
    const r = ROLE_BY_KEY[k]
    return r ? (zh ? r.labelZh : r.label) : k
  }

  // flat option list: "You" first, then personas grouped by side
  const groups = SIDES.map((side) => ({
    side,
    items: personas.filter((p) => sideOf(p.membershipKind) === side),
  })).filter((g) => g.items.length > 0)
  const options: ({ kind: 'self' } | { kind: 'persona'; persona: Persona })[] = [
    { kind: 'self' },
    ...groups.flatMap((g) => g.items.map((persona) => ({ kind: 'persona' as const, persona }))),
  ]

  const close = useCallback((focusButton = true) => {
    setOpen(false)
    if (focusButton) buttonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    requestAnimationFrame(() => listRef.current?.focus())
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const exit = () => {
    startTransition(async () => {
      try {
        const res = await exitPerspectiveAction()
        window.location.assign(res.home)
      } catch {
        toast.error(t('error'))
      }
    })
  }
  const choose = (i: number) => {
    const opt = options[i]
    if (!opt) return
    close(false)
    if (opt.kind === 'self') {
      if (perspective) exit()
      return
    }
    if (opt.persona.userId === data?.currentUserId) return
    const fallbackHome = homeOf(opt.persona.membershipKind)
    startTransition(async () => {
      try {
        const res = await switchPerspectiveAction(opt.persona.userId)
        window.location.assign(res.home || fallbackHome)
      } catch {
        toast.error(t('error'))
      }
    })
  }

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a - 1 + options.length) % options.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActive(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActive(options.length - 1)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault()
      close(e.key === 'Escape')
    }
  }

  useEffect(() => {
    if (!open) return
    document.getElementById(`${listId}-opt-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, listId])

  if (!data || (personas.length === 0 && !perspective)) return null

  const selfIndex = 0
  const selectedIndex = perspective
    ? Math.max(
        0,
        options.findIndex((o) => o.kind === 'persona' && o.persona.userId === data.currentUserId),
      )
    : selfIndex
  let idx = 0

  return (
    <>
      <div ref={rootRef} className={cn('relative', className)}>
        <button
          ref={buttonRef}
          type="button"
          data-tour="perspective"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          disabled={pending}
          onClick={() => {
            setActive(selectedIndex)
            setOpen((o) => !o)
          }}
          className={cn(
            'flex h-8 max-w-56 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] whitespace-nowrap transition-[background-color,border-color,color] duration-150',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60',
            perspective
              ? 'border-ember/40 bg-ember/10 text-fg hover:bg-ember/15'
              : 'border-border bg-surface text-muted hover:border-strong hover:text-fg',
          )}
        >
          <Eye className={cn('size-3.5 shrink-0', perspective ? 'text-ember' : 'text-subtle')} aria-hidden />
          <span className="hidden shrink-0 text-subtle sm:inline">{t('pill')}</span>
          <span className="min-w-0 truncate font-medium text-fg">
            {perspective ? perspective.personaName : t('you')}
          </span>
          <ChevronDown
            className={cn('size-3.5 shrink-0 text-subtle transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </button>

        <AnimatePresence>
          {open ? (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="absolute top-[calc(100%+8px)] right-0 z-50 w-[320px] origin-top-right overflow-hidden rounded-card border border-border bg-surface shadow-lg"
            >
              <div className="border-b border-border px-3.5 py-3">
                <p className="heading-sm text-fg">{t('title')}</p>
                <p className="mt-0.5 text-label text-muted">{t('description')}</p>
              </div>
              <div
                ref={listRef}
                id={listId}
                role="listbox"
                tabIndex={-1}
                aria-label={t('title')}
                aria-activedescendant={`${listId}-opt-${active}`}
                onKeyDown={onListKey}
                className="max-h-[360px] overflow-y-auto p-1.5 outline-none"
              >
                {(() => {
                  const i = idx++
                  return (
                    <Option
                      id={`${listId}-opt-${i}`}
                      active={active === i}
                      selected={selectedIndex === i}
                      onHover={() => setActive(i)}
                      onClick={() => choose(i)}
                      name={perspective?.realName ?? t('you')}
                      line={perspective ? t('backToSelf') : t('selfHint')}
                    />
                  )
                })()}
                {groups.map((g) => (
                  <div key={g.side} role="group" aria-label={t(`groups.${g.side}`)} className="mt-1.5">
                    <p
                      className="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-[0.06em] text-subtle uppercase"
                      aria-hidden
                    >
                      {t(`groups.${g.side}`)}
                    </p>
                    {g.items.map((p) => {
                      const i = idx++
                      return (
                        <Option
                          key={p.userId}
                          id={`${listId}-opt-${i}`}
                          active={active === i}
                          selected={selectedIndex === i}
                          onHover={() => setActive(i)}
                          onClick={() => choose(i)}
                          name={p.name}
                          line={[roleLabel(p.roleKey), p.partyName].filter(Boolean).join(' · ')}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {mounted && perspective
        ? createPortal(
            <PerspectiveBar
              name={perspective.personaName}
              role={current ? roleLabel(current.roleKey) : null}
              party={current?.partyName ?? null}
              pending={pending}
              onExit={exit}
            />,
            document.body,
          )
        : null}
    </>
  )
}

function Option({
  id,
  active,
  selected,
  onHover,
  onClick,
  name,
  line,
}: {
  id: string
  active: boolean
  selected: boolean
  onHover: () => void
  onClick: () => void
  name: string
  line: string
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      onMouseMove={onHover}
      onClick={onClick}
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-control px-2 py-1.5 transition-colors',
        active ? 'bg-surface-2' : 'hover:bg-surface-2/60',
      )}
    >
      <Avatar name={name} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-fg">{name}</span>
        <span className="block truncate text-label text-subtle">{line}</span>
      </span>
      {selected ? <Check className="size-4 shrink-0 text-accent" aria-hidden /> : null}
    </div>
  )
}

function PerspectiveBar({
  name,
  role,
  party,
  pending,
  onExit,
}: {
  name: string
  role: string | null
  party: string | null
  pending: boolean
  onExit: () => void
}) {
  const t = useTranslations('guide.perspective')
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[65] h-0.5 bg-ember" aria-hidden />
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.2 }}
        className="fixed bottom-5 left-1/2 z-[65] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-full bg-fg py-1.5 pr-1.5 pl-3.5 text-canvas shadow-lg"
      >
        <span className="relative grid size-5 shrink-0 place-items-center" aria-hidden>
          <span className="absolute inset-0 animate-ping rounded-full bg-ember/40 motion-reduce:animate-none" />
          <Eye className="relative size-3.5 text-ember" />
        </span>
        <p className="min-w-0 truncate text-[13px]">
          {t.rich('bar', { name, b: (c) => <strong className="font-semibold">{c}</strong> })}
          {role || party ? <span className="opacity-70"> · {[role, party].filter(Boolean).join(t('sep'))}</span> : null}
        </p>
        <button
          type="button"
          onClick={onExit}
          disabled={pending}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-canvas/15 px-3 text-label font-medium text-canvas transition-colors hover:bg-canvas/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember disabled:opacity-60"
        >
          <LogOut className="size-3.5" aria-hidden />
          {t('exit')}
        </button>
      </motion.div>
    </>
  )
}
