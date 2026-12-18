/**
 * Fe Trail Guide — in-product help for first-time users.
 *
 * Mount in the shells (all zero-prop client components):
 *   <CommandPalette />        global ⌘K / Ctrl+K palette (also hosts the guide singletons)
 *   <CommandPaletteTrigger /> optional top-bar search field  (data-tour="topbar-search")
 *   <GuideLauncher />         "?" help button → guide panel   (data-tour="topbar-help")
 *   <PerspectiveSwitcher />   "View as" pill for demo workspaces (renders nothing otherwise)
 *
 * Anywhere: <Term k="heat">炉次</Term> for an inline glossary definition.
 * Imperative: openPalette(), openGuide(tab?), startTour(id).
 */
export { CommandPalette, CommandPaletteTrigger, OPEN_PALETTE_EVENT, useModKey } from './command-palette'
export { GuideLauncher } from './guide-launcher'
export { GuideHost } from './guide-host'
export { PerspectiveSwitcher } from './perspective-switcher'
export { Term } from './term'
export { closeGuide, closePalette, endTour, openGuide, openPalette, startTour, togglePalette } from './store'
export type { PanelTab } from './store'
