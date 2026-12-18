'use client'

import { Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'
import { cn } from '@/lib/cn'
import { THEME_STORAGE_KEY } from './theme'

type Theme = 'light' | 'dark'

function subscribe(cb: () => void): () => void {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => mo.disconnect()
}
const getTheme = (): Theme => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light')
const getServerTheme = (): Theme => 'light'

export function setTheme(theme: Theme): void {
  if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark')
  else document.documentElement.removeAttribute('data-theme')
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    /* storage unavailable */
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, getServerTheme)
}

export function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations('shell.theme')
  const theme = useTheme()
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={next === 'dark' ? t('toDark') : t('toLight')}
      title={next === 'dark' ? t('toDark') : t('toLight')}
      className={cn(
        'grid size-8 place-items-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg',
        className,
      )}
    >
      {theme === 'dark' ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  )
}
