# Fe Trail

Fe Trail is a platform for steel product passports. Steel producers use it to register their products, onboard suppliers and sub-suppliers, map the production process, collect and review data, and publish signed passports. Buyers in the EU and in China can read those passports in English or Chinese. It also exports CBAM operator reports.

**Powered by Aeiforo, in partnership with SmartESG.**

The whole product is one Next.js app. The backend runs as server actions and route handlers in the same app, and data lives in Postgres through Drizzle.

## Quick start

Requirements: Node 20.18+ and pnpm 9.

```bash
pnpm install
cp .env.example .env.local     # fill in the values
pnpm db:push                   # apply the schema
pnpm db:seed                   # demo workspace: Aeiforo Steel 艾弗罗钢铁 (fictional)
pnpm dev                       # http://localhost:3100
```

## Scripts

| Command                                                      | Purpose                                                |
| ------------------------------------------------------------ | ------------------------------------------------------ |
| `pnpm dev` / `pnpm build` / `pnpm start`                     | Next.js on port 3100                                   |
| `pnpm check`                                                 | Type check, lint, format check and tests (the CI gate) |
| `pnpm typecheck` · `pnpm lint` · `pnpm format` · `pnpm test` | Run one check at a time                                |
| `pnpm db:push` · `pnpm db:seed` · `pnpm db:reset`            | Schema, demo data, rebuild                             |

A pre-commit hook (husky + lint-staged) lints and formats the files you've staged.

## Docs

- [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md): engineering rules, folder map, contracts and the data model.
- [`docs/STEEL_PASSPORT_PLAN.md`](docs/STEEL_PASSPORT_PLAN.md): product and architecture plan.

## Deploy

The app deploys to Vercel project `fe-trail` in region `sin1`. Pushes to `fe-trail` deploy to production. Environment variables are listed in [`.env.example`](.env.example).
