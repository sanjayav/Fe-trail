'use client'

/**
 * Guide store — one module-level store shared by the command palette, the
 * guide panel, the tour runner and the welcome modal (they are mounted in
 * different places of the shell). Persisted bits live in localStorage.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { isTourId, type TourId } from '@/domain/tours'

export type PanelTab = 'page' | 'tours' | 'glossary' | 'shortcuts'

export interface ActiveTour {
  id: TourId
  step: number
  /** direction of the last move, so skipped steps keep going the same way */
  dir: 1 | -1
}

interface GuideState {
  paletteOpen: boolean
  panelOpen: boolean
  panelTab: PanelTab
  glossaryQuery: string
  tour: ActiveTour | null
  done: TourId[]
  /** id of the component instance that renders the tour runner + welcome modal */
  host: string | null
  hydrated: boolean
}

const INITIAL: GuideState = {
  paletteOpen: false,
  panelOpen: false,
  panelTab: 'page',
  glossaryQuery: '',
  tour: null,
  done: [],
  host: null,
  hydrated: false,
}

let state: GuideState = INITIAL
const listeners = new Set<() => void>()

function set(patch: Partial<GuideState>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useGuide<T>(select: (s: GuideState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(INITIAL),
  )
}

// ─── localStorage ────────────────────────────────────────────────────────────
export const STORAGE = {
  tour: 'ft-guide:tour',
  done: 'ft-guide:done',
  recent: (surface: string) => `ft-guide:recent:${surface}`,
  welcome: (tenantId: string, userId: string) => `ft-guide:welcome:${tenantId}:${userId}`,
}

export function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as unknown) : null
  } catch {
    return null
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable (private mode) */
  }
}

/** Load persisted tour progress once on the client. */
export function useHydrateGuide(): void {
  useEffect(() => {
    if (state.hydrated) return
    const rawTour = readJson(STORAGE.tour)
    let tour: ActiveTour | null = null
    if (rawTour && typeof rawTour === 'object') {
      const r = rawTour as { id?: unknown; step?: unknown }
      if (isTourId(r.id) && typeof r.step === 'number' && r.step >= 0) tour = { id: r.id, step: r.step, dir: 1 }
    }
    const rawDone = readJson(STORAGE.done)
    const done = Array.isArray(rawDone) ? rawDone.filter(isTourId) : []
    set({ tour, done, hydrated: true })
  }, [])
}

// ─── Actions ─────────────────────────────────────────────────────────────────
export function openPalette(): void {
  set({ paletteOpen: true, panelOpen: false })
}
export function closePalette(): void {
  set({ paletteOpen: false })
}
export function togglePalette(): void {
  set({ paletteOpen: !state.paletteOpen, panelOpen: false })
}

export function openGuide(tab?: PanelTab, glossaryQuery?: string): void {
  set({
    panelOpen: true,
    paletteOpen: false,
    panelTab: tab ?? state.panelTab,
    glossaryQuery: glossaryQuery ?? state.glossaryQuery,
  })
}
export function closeGuide(): void {
  set({ panelOpen: false })
}
export function setPanelTab(tab: PanelTab): void {
  set({ panelTab: tab })
}
export function setGlossaryQuery(q: string): void {
  set({ glossaryQuery: q })
}

export function startTour(id: TourId, step = 0): void {
  const tour: ActiveTour = { id, step, dir: 1 }
  writeJson(STORAGE.tour, { id, step })
  set({ tour, panelOpen: false, paletteOpen: false })
}

export function gotoStep(step: number, dir: 1 | -1): void {
  if (!state.tour) return
  const tour: ActiveTour = { ...state.tour, step, dir }
  writeJson(STORAGE.tour, { id: tour.id, step })
  set({ tour })
}

export function endTour(completed: boolean): void {
  const id = state.tour?.id
  writeJson(STORAGE.tour, null)
  const done = completed && id && !state.done.includes(id) ? [...state.done, id] : state.done
  if (done !== state.done) writeJson(STORAGE.done, done)
  set({ tour: null, done })
}

export function resetTourProgress(): void {
  writeJson(STORAGE.tour, null)
  writeJson(STORAGE.done, null)
  set({ tour: null, done: [] })
}

/** Exactly one mounted guide component renders the singletons (tour runner, welcome modal). */
export function useHostClaim(id: string): boolean {
  const host = useGuide((s) => s.host)
  useEffect(() => {
    if (host === null) set({ host: id })
  }, [host, id])
  useEffect(
    () => () => {
      if (state.host === id) set({ host: null })
    },
    [id],
  )
  return host === id
}
