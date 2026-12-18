'use client'

import { ChevronDown, LogOut } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/cn'

export function UserMenu({ name, email, className }: { name: string; email: string; className?: string }) {
  const t = useTranslations('shell.user')
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const firstItemRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    firstItemRef.current?.focus()
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('menu')}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 items-center gap-2 rounded-control pr-1.5 pl-1 text-[13px] text-fg transition-colors hover:bg-surface-2"
      >
        <Avatar name={name} size="sm" />
        <span className="hidden max-w-36 truncate font-medium sm:inline">{name}</span>
        <ChevronDown className={cn('size-3.5 text-subtle transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t('menu')}
          className="absolute top-[calc(100%+6px)] right-0 z-50 w-64 overflow-hidden rounded-card border border-border bg-surface shadow-md"
        >
          <div className="flex items-center gap-3 border-b border-border px-3.5 py-3">
            <Avatar name={name} />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-fg">{name}</p>
              <p className="truncate text-label text-subtle">{email}</p>
            </div>
          </div>
          {/* A route handler (not a server action) so both cookie variants are cleared. */}
          <form action="/api/auth/signout" method="post" className="p-1">
            <button
              ref={firstItemRef}
              type="submit"
              role="menuitem"
              className="flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[13px] text-muted outline-none hover:bg-surface-2 hover:text-fg focus-visible:bg-surface-2 focus-visible:text-fg"
            >
              <LogOut className="size-4" aria-hidden />
              {t('signOut')}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  )
}
