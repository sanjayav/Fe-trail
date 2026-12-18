/**
 * Guided tours for the Guide panel (src/components/guide).
 *
 * A step points at a page (`route`, or the href of a shell nav item via
 * `navKey`) and at an element on it (`anchor`: CSS selectors tried in order —
 * prefer `[data-tour="…"]`). When no anchor is found the step is shown centred,
 * or skipped when `optional`. Titles and bodies are message keys under
 * `guide.tours.<tourId>.<stepId>.{title,body}`.
 *
 * Route templates may use the sample ids the guide context resolves for the
 * current workspace: {productId} {passportId} {supplierId} {taskId}. A step
 * whose template can't be filled falls back to `fallbackRoute`.
 */

export type TourId = 'welcome' | 'productToPassport' | 'supplierCollab' | 'rolesAccess' | 'cbam' | 'supplierWelcome'
export type TourSurface = 'console' | 'portal'
export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center'
export type TourSampleKey = 'productId' | 'passportId' | 'supplierId' | 'taskId'

export interface TourStep {
  id: string
  /** pathname (+ optional query) or template with {sampleKey}; omitted = stay on the current page */
  route?: string
  /** used when `route` has a template that can't be filled */
  fallbackRoute?: string
  /** shell nav item key; when present in the user's nav its href wins over `route` */
  navKey?: string
  /** selectors tried in order; omitted = centred card */
  anchor?: readonly string[]
  placement?: TourPlacement
  /** skip the step (instead of centring it) when the anchor or nav item is missing */
  optional?: boolean
}

export interface TourDef {
  id: TourId
  surface: TourSurface
  /** rough duration shown on the card */
  minutes: number
  steps: TourStep[]
}

/** Page-header actions: DESIGN's `PageHeader tourId` first, then the header's own buttons. */
const headerActions = (tourId: string): readonly string[] => [
  `[data-tour="${tourId}"]`,
  'main header .shrink-0:has(button, a)',
  'main header h1',
]
const nav = (key: string): string => `[data-tour="nav-${key}"]`

export const TOURS: TourDef[] = [
  {
    id: 'welcome',
    surface: 'console',
    minutes: 2,
    steps: [
      {
        id: 'workspace',
        route: '/console',
        anchor: ['[data-tour="workspace"]', '[data-tour="workspace-switcher"]', 'aside .shadow-xs'],
        placement: 'right',
      },
      { id: 'nav', anchor: ['[data-tour="sidebar-nav"]', 'aside nav'], placement: 'right' },
      { id: 'home', anchor: ['[data-tour="home-hero"]', 'main h1'], placement: 'bottom' },
      { id: 'search', anchor: ['[data-tour="topbar-search"]'], placement: 'bottom' },
      { id: 'perspective', anchor: ['[data-tour="perspective"]'], placement: 'bottom', optional: true },
      { id: 'help', anchor: ['[data-tour="topbar-help"]'], placement: 'bottom' },
    ],
  },
  {
    id: 'productToPassport',
    surface: 'console',
    minutes: 4,
    steps: [
      { id: 'products', navKey: 'products', route: '/console/products', anchor: [nav('products')], placement: 'right' },
      {
        id: 'process',
        route: '/console/products/{productId}/process',
        fallbackRoute: '/console/products',
        anchor: ['[data-tour="process-canvas"]', 'main h1'],
        placement: 'bottom',
      },
      { id: 'suppliers', route: '/console/suppliers', anchor: headerActions('suppliers-actions'), placement: 'bottom' },
      { id: 'requests', route: '/console/tasks', anchor: headerActions('tasks-actions'), placement: 'bottom' },
      {
        id: 'review',
        route: '/console/tasks?tab=review',
        anchor: ['[data-tour="tasks-tabs"]', 'main nav a[href*="tab=review"]', 'main nav'],
        placement: 'bottom',
      },
      {
        id: 'create',
        route: '/console/passports/new',
        anchor: ['[data-tour="passport-new-form"]', 'main form', 'main h1'],
        placement: 'top',
      },
      {
        id: 'publish',
        route: '/console/passports/{passportId}',
        fallbackRoute: '/console/passports',
        anchor: headerActions('passport-actions'),
        placement: 'bottom',
      },
      {
        id: 'public',
        route: '/console/passports/{passportId}',
        fallbackRoute: '/console/passports',
        anchor: ['[data-tour="passport-public-link"]', 'main a[href^="/p/"]'],
        placement: 'bottom',
      },
    ],
  },
  {
    id: 'supplierCollab',
    surface: 'console',
    minutes: 3,
    steps: [
      { id: 'invite', route: '/console/suppliers', anchor: headerActions('suppliers-actions'), placement: 'bottom' },
      {
        id: 'tiers',
        route: '/console/suppliers',
        anchor: ['[data-tour="supplier-tree"]', 'main [role="tree"]', 'main table', 'main ul'],
        placement: 'top',
      },
      {
        id: 'profile',
        route: '/console/suppliers/{supplierId}',
        fallbackRoute: '/console/suppliers',
        anchor: ['[data-tour="supplier-profile"]', 'main h1'],
        placement: 'bottom',
      },
      {
        id: 'delegate',
        route: '/console/tasks/{taskId}',
        fallbackRoute: '/console/tasks',
        anchor: ['[data-tour="task-delegation"]', 'main h1'],
        placement: 'bottom',
      },
      {
        id: 'evidence',
        route: '/console/tasks/{taskId}',
        fallbackRoute: '/console/tasks',
        anchor: ['[data-tour="task-evidence"]', 'main input[type="file"]', 'main form'],
        placement: 'top',
      },
      {
        id: 'review',
        route: '/console/tasks?tab=review',
        anchor: ['[data-tour="tasks-tabs"]', 'main nav a[href*="tab=review"]', 'main nav'],
        placement: 'bottom',
      },
    ],
  },
  {
    id: 'rolesAccess',
    surface: 'console',
    minutes: 3,
    steps: [
      {
        id: 'team',
        navKey: 'team',
        route: '/console/team',
        anchor: headerActions('team-actions'),
        placement: 'bottom',
      },
      {
        id: 'roles',
        route: '/console/team',
        anchor: ['[data-tour="team-roles"]', 'main table', 'main ul'],
        placement: 'top',
      },
      {
        id: 'studio',
        navKey: 'access',
        anchor: ['[data-tour="access-studio"]', nav('access'), 'main h1'],
        placement: 'bottom',
        optional: true,
      },
      { id: 'viewAs', anchor: ['[data-tour="perspective"]'], placement: 'bottom', optional: true },
      { id: 'audit', navKey: 'audit', route: '/console/audit', anchor: [nav('audit'), 'main h1'], placement: 'right' },
    ],
  },
  {
    id: 'cbam',
    surface: 'console',
    minutes: 2,
    steps: [
      { id: 'overview', navKey: 'cbam', route: '/console/cbam', anchor: [nav('cbam'), 'main h1'], placement: 'right' },
      {
        id: 'values',
        route: '/console/cbam',
        anchor: ['[data-tour="cbam-table"]', 'main table'],
        placement: 'top',
      },
      {
        id: 'copilot',
        navKey: 'copilot',
        route: '/console/cbam/copilot',
        anchor: ['[data-tour="copilot"]', nav('copilot'), 'main h1'],
        placement: 'bottom',
        optional: true,
      },
      {
        id: 'export',
        route: '/console/cbam',
        anchor: ['[data-tour="cbam-export"]', 'main a[href^="/api/cbam/export"]'],
        placement: 'bottom',
      },
    ],
  },
  {
    id: 'supplierWelcome',
    surface: 'portal',
    minutes: 2,
    steps: [
      { id: 'home', route: '/portal', anchor: ['[data-tour="home-hero"]', 'main h1'], placement: 'bottom' },
      { id: 'tasks', navKey: 'tasks', route: '/portal/tasks', anchor: [nav('tasks'), 'main h1'], placement: 'right' },
      {
        id: 'subSuppliers',
        navKey: 'subSuppliers',
        anchor: [nav('subSuppliers'), 'main h1'],
        placement: 'right',
        optional: true,
      },
      {
        id: 'company',
        navKey: 'company',
        route: '/portal/company',
        anchor: [nav('company'), 'main h1'],
        placement: 'right',
      },
      { id: 'help', anchor: ['[data-tour="topbar-help"]'], placement: 'bottom' },
    ],
  },
]

export const TOUR_BY_ID: Record<TourId, TourDef> = Object.fromEntries(TOURS.map((t) => [t.id, t])) as Record<
  TourId,
  TourDef
>

export function isTourId(v: unknown): v is TourId {
  return typeof v === 'string' && v in TOUR_BY_ID
}

export function toursFor(surface: TourSurface): TourDef[] {
  return TOURS.filter((t) => t.surface === surface)
}

/** Fill {sampleKey} placeholders; null when one is missing. */
export function fillRoute(template: string, samples: Partial<Record<TourSampleKey, string | null>>): string | null {
  let missing = false
  const out = template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = samples[k as TourSampleKey]
    if (!v) missing = true
    return v ? encodeURIComponent(v) : ''
  })
  return missing ? null : out
}
