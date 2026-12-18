# CLAUDE.md — Fe Trail

Fe Trail is a steel Digital Product Passport platform. Aeiforo owns the product; SmartESG is the partner selling in China. The first client is a Chinese steel mill that sells to buyers in the EU and in China.

The entire product is this repository: a single Next.js 15 app: the App Router, server actions, Drizzle, and postgres.js. It runs on Vercel (sin1) at `fetrail.aeiforo.co.uk` (platform) and `passport.aeiforo.co.uk` (public passports only; see `src/lib/site.ts` and the redirects in `next.config.ts`), against Supabase Postgres (Singapore, transaction pooler on port 6543). It stays portable to Chinese cloud hosting (`output: 'standalone'`). The app connects as the table owner; RLS is on for every table and the Supabase Data API roles (`anon`, `authenticated`) have no grants, so the database is reachable only through the app.

**Read `docs/CONVENTIONS.md` before writing code.** It holds the folder map, the auth/RBAC/trust contracts, and the data-model conventions. The plan is in `docs/STEEL_PASSPORT_PLAN.md`.

## Hard rules

1. **Scope every tenant query.** Every table that holds tenant data has a non-null `tenant_id`, and every query filters on `ctx.tenantId`. Ids sent by the client must be checked against the tenant before they're used, and `can()` must be scoped as narrowly as the write. Tenant isolation is enforced in the app; Postgres RLS currently only blocks the Supabase Data API (no per-tenant policies yet).
2. **Follow the mutation pattern.** Mutations are server actions that run in this order:
   1. `requireTenant()`, `requirePortal()` or `requirePlatform()`
   2. `assertCan()`
   3. zod validation
   4. the write
   5. `appendAudit()`
   6. `revalidatePath()`
3. **Default to append-only.** `data_points`, `passport_versions`, `passport_events`, and `audit_events` are never updated in place. A correction is a new row that sets `supersedesId`.
4. **Use the trust helpers.** Never hand-build a BPN or USCC; use `src/server/trust/{bpn,uscc}.ts`. Passports are signed with JCS (RFC 8785) plus Ed25519 via `src/server/trust/sign.ts`.
5. **Ship every string in both languages.** All user-visible text goes through next-intl, in English and in natural, professional Simplified Chinese (`messages/{en,zh-CN}/<ns>.json`).
6. **Make no runtime requests to external services.** The product must work from mainland China, so nothing may load at runtime from Google, CDNs, reCAPTCHA, GA/GTM, or Gravatar. Fonts are self-hosted with `next/font`.
7. **The public passport `/p/[id]` must render on the server.** Nothing above the fold may depend on client JavaScript.
8. **Use design tokens only.** Colours and type come from `src/styles/tokens.css`; never use raw hex values in components. Honour `prefers-reduced-motion`.
9. **Label draft regulations honestly.** The ESPR steel delegated act is a draft that has not been adopted, and its carbon classes are indicative. Any UI that mentions them must say so.
10. **No `any`.** Type-checking is strict and `noUncheckedIndexedAccess` is on.

## Commands

`pnpm dev` (:3100) · `pnpm check` (typecheck + lint + format + test; must pass) · `pnpm db:push` · `pnpm db:seed`

Commits use the imperative mood with a scope, for example `fe-trail: add passport revoke`.
