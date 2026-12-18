# Fe Trail — engineering conventions

Fe Trail is a steel product passport platform. **Powered by Aeiforo, in partnership with SmartESG.** The first client is a steel mill in mainland China that sells to both EU and Chinese buyers. Product plan: [`STEEL_PASSPORT_PLAN.md`](STEEL_PASSPORT_PLAN.md).

Stack: Next.js 15.5 App Router, React 19, TypeScript strict, Tailwind v4, next-intl, Drizzle + postgres.js on Supabase Postgres (Singapore).

## Rules

1. **Server components by default.** Add `'use client'` only for state, effects or browser APIs. Mutations are **server actions** in an `actions.ts` next to the page, calling services in `src/server/services/*`. Every action:
   1. gets the context: `requireTenant()` / `requirePortal()` / `requirePlatform()` — **outside** any `try`, or rethrow with `unstable_rethrow`, so redirects aren't swallowed;
   2. checks permission with `can()` / `assertCan()` **at the narrowest correct scope** (an unscoped `can()` means "anywhere", which is too loose for writes to a specific object);
   3. validates input with **zod**, and verifies every client-supplied id belongs to `ctx.tenantId` before use;
   4. writes through Drizzle, **always filtering by `ctx.tenantId`**;
   5. calls `appendAudit(...)`, then `revalidatePath(...)`.

   Actions return `ActionResult` from `@/lib/action`.

2. **Append-only data.** `data_points` go through `recordDataPoint()` (supersedes chain + canonical `rowHash`); `passport_versions`, `passport_events` and `audit_events` are never updated.
3. **Every user-visible string goes through next-intl**, in English and natural, professional Simplified Chinese (`messages/{en,zh-CN}/<ns>.json`, identical keys). Preferred terms: 产品数字护照 (DPP), 碳足迹, 炉号, 卷号, 质量证明书, 欧盟碳边境调节机制 (CBAM), 隐含排放, 供应商, 下级供应商, 主数据, 工艺流程, 审核, 发布. Bilingual DB fields (`name` + `nameZh`) render via `pick(locale, en, zh)` from `@/lib/i18n-text`.
4. **Dates** always format with `timeZone: APP_TIME_ZONE` (`@/lib/datetime`); the host runs in UTC. **CSV** cells go through `csvCell` (`@/lib/csv`, formula-injection safe).
5. **Design tokens only** (`src/styles/tokens.css`). No raw hex in components. Accent ("Temper Blue") is for actions, selection and focus; status colours always pair with an icon or text. Identifiers (BPN, UPI, heat/coil, hashes, USCC) use `<Mono>`; numbers use `tabular-nums`.
6. **Motion** via `motion/react`, sparingly; honour `prefers-reduced-motion`. Nothing animates on first paint of the public passport.
7. **No external runtime requests** — the product must work in mainland China (no CDNs, Google services, reCAPTCHA, analytics tags or remote images).
8. **No `any`.** Use `unknown` and narrow. `noUncheckedIndexedAccess` is on.
9. **Demo data only from `src/server/db/seed.ts`.** No hard-coded fake data in pages.
10. **Quality gate:** `pnpm check` (typecheck, ESLint with zero warnings, Prettier, Vitest) must pass; CI and the pre-commit hook enforce it.

## Folder map

| Area                | Path                                                                                                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes (App Router) | `src/app/` — public `/`, `/trial`, `/login`, `/invite/[token]`, `/p/[id]`; `/console/**` (producer), `/portal/**` (suppliers, labs, customers), `/admin/**` (Aeiforo / SmartESG), `/api/**`                                                                           |
| Design system       | `src/styles/`, `src/components/ui/` (import from `@/components/ui`), `src/components/brand/`, `src/components/shell/`                                                                                                                                                 |
| Auth, session, RBAC | `src/server/auth/` (`session.ts`, `rbac.ts`, `actions.ts`, `invitations.ts`, `jwt.ts`), `src/middleware.ts`                                                                                                                                                           |
| Trust               | `src/server/trust/` — `bpn.ts` (CX-0010), `uscc.ts` (GB 32100), `sign.ts` (JCS + Ed25519)                                                                                                                                                                             |
| Domain services     | `src/server/services/` — one file per area (`products`, `suppliers`, `masterdata`, `process`, `tasks`, `datapoints`, `production`, `passports`, `passport-issue`, `cbam`, `team`, `org`, `brand`, `leads`, `admin`, `audit`, `files`, `platform-events`, `dashboard`) |
| Database            | `src/server/db/` — `schema.ts` (Drizzle), `client.ts`, `seed.ts`, `reset.ts`                                                                                                                                                                                          |
| Domain constants    | `src/domain/` — roles & permissions, data sets 1.0/1.5/2.0, process-route templates, passport body type                                                                                                                                                               |
| Shared helpers      | `src/lib/` — `action`, `cn`, `csv`, `datetime`, `i18n-text`                                                                                                                                                                                                           |
| Messages            | `messages/{en,zh-CN}/<namespace>.json`                                                                                                                                                                                                                                |
| Tests               | `tests/` (Vitest)                                                                                                                                                                                                                                                     |

The console, portal and admin layouts render their shell and call the matching `require*()`; the public passport (`src/app/p/`) has its own server-rendered chrome.

## Routes (the nav is built from this list; don't invent other top-level routes)

**Console** `/console` (producer org):

- `/console`: home dashboard
- `/console/passports`
- `/console/passports/new`
- `/console/passports/[id]`
- `/console/production`
- `/console/tasks`
- `/console/products`
- `/console/products/[id]`
- `/console/products/[id]/process`
- `/console/suppliers`
- `/console/suppliers/[id]`
- `/console/master-data`, with tabs: sites, materials, certificates
- `/console/registry`
- `/console/cbam`
- `/console/organisation`
- `/console/team`
- `/console/brand`
- `/console/audit`
- `/console/upgrade`

**Portal** `/portal` (supplier, sub-supplier, lab or verifier user):

- `/portal`
- `/portal/tasks`
- `/portal/tasks/[id]`
- `/portal/company`
- `/portal/sub-suppliers`
- `/portal/team`

**Admin** `/admin` (Aeiforo or SmartESG staff):

- `/admin`
- `/admin/leads`
- `/admin/leads/[id]`
- `/admin/tenants`
- `/admin/tenants/[id]`
- `/admin/activity`

**Public**:

- `/`: landing
- `/trial`: free trial or full-platform request
- `/login`
- `/invite/[token]`
- `/p/[id]`: public passport, server-rendered, `?lang=en|zh-CN`, `?view=public|customer|authority`
- `/api/passports/[id]/qr.svg`
- `/api/passports/[id]/verify`
- `/api/files/[id]`
- `/api/brand-asset/[id]`

## Contracts

### Session — `src/server/auth/session.ts`

```ts
export interface SessionUser {
  userId: string
  email: string
  name: string
  locale: 'en' | 'zh-CN'
  platformRole: 'owner' | 'partner' | null
}
export interface TenantCtx extends SessionUser {
  tenantId: string
  tenant: {
    id: string
    slug: string
    name: string
    nameZh: string | null
    plan: 'trial' | 'full'
    trialEndsAt: Date | null
    bpnl: string | null
    uscc: string | null
    limits: { products: number; passports: number; suppliers: number } | null
  }
  membership: { kind: 'internal' | 'supplier' | 'third_party' | 'customer'; partyId: string | null }
  roles: { role: RoleKey; scopeType: ScopeType; scopeId: string | null }[]
}
export async function getSession(): Promise<SessionUser | null>
export async function requireSession(): Promise<SessionUser> // redirect('/login') if none
export async function requireTenant(): Promise<TenantCtx> // internal members only; external users → redirect('/portal')
export async function requirePortal(): Promise<TenantCtx> // external (supplier/third_party/customer) members; internal → redirect('/console')
export async function requirePlatform(): Promise<SessionUser> // platformRole required, else redirect('/login')
```

- **`src/server/auth/actions.ts`** (`'use server'`):
  - `signInAction(prev, formData)` reads email and password, sets the session cookie, then redirects to `/admin`, `/console` or `/portal` according to the user.
  - `signOutAction()`
  - `acceptInviteAction(prev, formData)` reads the token, name and password.
  - `setLocaleAction(locale)` sets the `NEXT_LOCALE` cookie and updates `users.locale` when signed in.
- **`src/server/auth/rbac.ts`**:
  - `can(ctx, permission, scope?: { type: ScopeType; id?: string }): boolean`
  - `assertCan(...)`: throws `ForbiddenError` when access is denied.

  Org-scoped grants cover everything below them. Product-scoped grants cover that product and its steps and passports. To resolve a step or passport, pass `{ type:'product', id: productId }`. Permissions come from `src/domain/roles.ts`.

- **`src/server/services/audit.ts`**:
  - `appendAudit({ tenantId, actorUserId, action, entityType, entityId?, data? })`: SHA-256 hash chain per tenant, written under a transaction with `pg_advisory_xact_lock`.
  - `verifyAuditChain(tenantId)`
- **`src/server/services/platform-events.ts`**: `recordPlatformEvent({ tenantId?, actorUserId?, type, summary, data? })`. Used for the admin activity feed.
- **`src/server/services/files.ts`**:
  - `saveUpload({ tenantId, uploadedBy, file: File }): Promise<{ id: string; sha256: string; name: string }>`. Limit is 8 MB.
  - Files are served from `/api/files/[id]`, which requires the same tenant or a party member. Public brand assets are served from `/api/brand-asset/[id]`.
- **`src/server/trust/`**:
  - `bpn.ts`: `mintBpn(kind: 'L'|'S'|'A', seed: string): string` and `isValidBpn(s)`. The check digits follow ISO 7064 MOD 1271-36 over characters 5–16, which must be ≡ 1. Public Catena-X example: `BPNL00000003AYRE`.
  - `uscc.ts`: `isValidUscc(s)`, following GB 32100-2015 with a mod-31 check.
  - `sign.ts`:
    - `canonicalize(obj): string` (RFC 8785 JCS via the `canonicalize` package)
    - `sha256Hex(str|Buffer)`
    - `signBody(body) → { signature, keyId, bodySha256 }` (Ed25519 via `node:crypto`; key from env `ISSUER_KEY_PKCS8_B64`)
    - `verifyBody(body, signature): boolean`
    - `issuerDid(): string` (`did:web:<host>`)
    - `publicKeyJwk()`

### UI kit — `@/components/ui`

- `Button`: `{ variant?: 'primary'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; loading?: boolean } & ButtonHTMLAttributes`
- `ButtonLink`: same variants plus `href`, renders `next/link`.
- Form controls:
  - `Input`, `Textarea`, `Select` (native, styled), `Checkbox`
  - `Field`: `{ label: string; htmlFor?: string; hint?: string; error?: string; required?: boolean; children }`
  - `SubmitButton`: client; `useFormStatus` pending state.
  - `FormMessage`: `{ state: ActionResult }`. Shows the error, or a success message.
- `Card`: `{ title?: ReactNode; description?: ReactNode; actions?: ReactNode; className?; children }`
- `Badge`: `{ tone?: 'neutral'|'accent'|'success'|'warning'|'danger'|'info'; dot?: boolean; children }`
- `StatusBadge`: `{ status: string }`. Maps passport, task, party and lead states to a tone plus a translated label (ns `common.status.*`).
- `PageHeader`: `{ eyebrow?: string; title: string; description?: string; actions?: ReactNode; back?: { href: string; label: string } }`
- `EmptyState`: `{ icon?: LucideIcon; title: string; description?: string; action?: ReactNode }`
- Tables:
  - `Table`, `THead`, `TBody`, `TR`, `TH`, `TD`: styled primitives, with `numeric` (right align plus tabular) as an optional prop on `TD`/`TH`.
  - `TableCard`: a table inside a card, with an optional toolbar.
- `Tabs`: `{ items: { href: string; label: string; active?: boolean; count?: number }[] }`. Link-based.
- `Stat`: `{ label: string; value: ReactNode; hint?: ReactNode; trend?: 'up'|'down'|null }`
- `Sheet`: client; `{ open; onOpenChange; title; description?; children; footer? }`. Right-side drawer.
- `Dialog`: client; same props.
- `Mono`: `{ children; copy?: boolean }`. Identifier text with an optional copy button.
- `Avatar`: `{ name: string; size?: 'sm'|'md' }`. Initials only.
- `Progress`: `{ value: number; max?: number; tone? }`
- `Stepper`: `{ steps: { label: string; state: 'done'|'current'|'todo' }[] }`
- `Kbd`, `Divider`, `Tooltip` (CSS-only `title` fallback is fine).
- Toasts: `import { toast } from 'sonner'`. The `<Toaster>` is mounted in the root layout.

### Shells

`ConsoleShell`, `PortalShell` and `AdminShell` live in `src/components/shell/`. Each has:

- a sidebar with grouped nav and the animated brand tile at the top
- a top bar with breadcrumbs slot, locale switch (EN | 中文) and user menu
- the content area, with max width 1280 and padding

Layouts pass the context to them.

## Domain constants (import, don't duplicate)

- `src/domain/roles.ts`: `PERMISSIONS`, `ROLES`, `ROLE_BY_KEY`, `EXTERNAL_ROLES`.
- `src/domain/datasets.ts`: `ATTRIBUTES`, `ATTRIBUTE_BY_KEY`, `DATA_SETS` (1.0 / 1.5 / 2.0), `GROUP_LABELS`, `performanceClass(pcf)`.
- `src/domain/process-templates.ts`: `ROUTE_TEMPLATES`, `OPTIONAL_STEPS`, `ROUTE_LABELS`.

## Demo data

All demo data is **fictional**. Never use a real steel producer, supplier, lab, certifier or customer name, and never real certificate or EPD numbers.

### Pilot workspace (seeded by `pnpm db:seed`, additive and idempotent)

- **Aeiforo Steel Co., Ltd. · 艾弗罗钢铁有限公司**, slug `aeiforo-steel`, kind `pilot`, partner `smartesg`, locale `zh-CN`.
- Loaded with the shared sample world from `src/server/demo/sample-data.ts`.

**Users**: tenant demo users share `FeTrail-Demo-2026!`; platform staff (`admin@aeiforo.demo`, `partner@smartesg.demo`) use the secret `PLATFORM_PASSWORD`. The login page lists demo users only when `FE_TRAIL_SHOW_DEMO=1`.

| Email                         | Role                                       |
| ----------------------------- | ------------------------------------------ |
| `owner@aeiforo-steel.demo`    | org_owner                                  |
| `product@aeiforo-steel.demo`  | product_admin                              |
| `reviewer@aeiforo-steel.demo` | reviewer                                   |
| `supplier@aeiforo-steel.demo` | supplier_admin, tier-1 pellet supplier     |
| `mine@aeiforo-steel.demo`     | supplier_admin, tier-2 mine (sub-supplier) |
| `lab@aeiforo-steel.demo`      | lab                                        |
| `importer@aeiforo-steel.demo` | customer_viewer, EU importer               |
| `admin@aeiforo.demo`          | platformRole owner                         |
| `partner@smartesg.demo`       | platformRole partner                       |

**Sample world**: producer sites "Aeiforo Works · 艾弗罗基地", a tiered supplier network, a lab, a verifier and an EU customer (all invented); 3 products, process maps, heats → slabs → coils with provenance-tracked data points, tasks in every state, 2 published signed passports (`FT-AEI-H263K1187-05523`, `-05524`), 1 in review, 1 draft, scans and a brand theme.

### Workspaces, sample data and "view as"

- `tenants.kind`: `sandbox` (self-serve via `/signup`, 30 days), `pilot` (provisioned by platform staff), `customer`.
- Every row written by `loadSampleData` has `is_sample = true`; `clearSampleData` deletes exactly those rows. `resetWorkspace` (sandbox only) keeps the owners, the tenant row and the audit chain.
- Sample personas have undeliverable `@sample.fetrail.invalid` emails and unusable passwords.
- "View as" (`src/server/auth/perspective.ts`): only an org_owner/org_admin of a sandbox or pilot workspace may act as an `is_sample` persona of the same workspace. The `ft_view_as` cookie is signed, lasts 2 h and is re-validated on every request; switch and exit are audited.
- `pnpm db:remove-tenant <slug>` prints what it would delete; it deletes only with `--confirm`.

## Database safety

- Every table in `src/server/db/schema.ts` ends with `.enableRLS()`. Without it, `drizzle-kit push` would switch row-level security **off** on Supabase and reopen the Data API. New tables must add it too.
- `pnpm db:push` runs `--verbose --strict`: it lists the SQL and asks before applying. Never add `--force` against the production database.

## Data model conventions

### `data_points` addressing

Each row in `data_points` is identified by `subjectType` and `subjectId` (the uuid as text). There are five subject types:

- `product`: model-level facts such as grade, standard, PCF method and EPD.
- `trace_unit`: heat-, slab- or coil-level facts such as chemistry, mechanicals, MTC, heat number and CBAM per-heat figures. `subjectId` is the `trace_units.id`.
- `passport`: overrides captured while preparing one passport.
- `party`: supplier-level declarations, such as pellet origin and precursor emissions.
- `site`: installation-level facts, such as CBAM installation id and renewable share.

**Values.** `value` is stored as `{ v: <string|number|boolean> }`, or `{ fileId, name }` for file attributes.

**Superseding.** A new submission inserts a new row with `supersedesId` pointing to the previous row. Rows are never updated, except for the verification fields set on review.

### Resolving attributes for a passport

Implemented once in `src/server/services/datapoints.ts` as `resolveAttributes(tenantId, { passportId, traceUnitId, productId, siteIds, partyIds }) → Record<attributeKey, ResolvedValue>`.

For each attribute:

1. Collect the latest non-superseded, non-rejected row.
2. Check sources in precedence order: passport → coil (`trace_unit`) → its parents (slab → heat) → product → site → party.

`ResolvedValue` is:

```ts
{
  value: unknown
  unit: string | null
  sourceKind
  verification
  subjectType
  subjectId
  dataPointId
  submittedBy: string | null
  evidenceFileId: string | null
  recordedAt: Date
}
```

### Issuing a passport version

`src/server/services/passport-issue.ts` exports:

```ts
issuePassportVersion({ tenantId, passportId, actorUserId, changeReason }): Promise<{ version: number; bodySha256: string }>
```

When called, it:

1. Builds the passport body from `resolveAttributes` plus the product, producer, site, trace and brand details.
2. Canonicalises the body (JCS) and signs it.
3. Inserts a `passport_versions` row.
4. Sets `passports.state='published'`, `currentVersion` and `publishedAt`.
5. Writes `passport_events` and `appendAudit`.

The module must be **pure server code**: no `next/*` imports, no `revalidatePath` and no `server-only`. The seed script runs it under tsx. The same rule applies to everything that `passport-issue.ts`, `datapoints.ts`, `audit.ts` and `trust/*` import. Callers do the revalidation themselves.

The client module `src/server/db/client.ts` imports `'server-only'`. The seed runs with `--conditions=react-server`, so that import resolves to a no-op.

### Body shape

The body is a `PassportBody` type in `src/domain/passport-body.ts` (read by the public page). It is roughly:

```ts
{ '@context', id: upi, type: 'SteelProductPassport', dataSet, issuer: { did, name, uscc, bpnl }, product: {...}, trace: { heat, slab, coil, quantityT, producedAt, site }, attributes: { [key]: { value, unit, tier, source, verification } }, issuedAt, version }
```
