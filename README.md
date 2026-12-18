# Fe Trail

Fe Trail is a platform for steel product passports. It covers the product catalogue, supplier onboarding, process maps, data collection, and signed passports in English and Chinese.

It is **powered by Aeiforo, in partnership with SmartESG.**

The whole product is a single Next.js app, [`apps/fe-trail`](apps/fe-trail). Its backend runs as server actions and route handlers. The database is Postgres, accessed through Drizzle.

## Quick start

These steps need Node 20.18 or later and pnpm 9.

```bash
pnpm install
cp apps/fe-trail/.env.example apps/fe-trail/.env.local   # fill in the values
pnpm db:push && pnpm db:seed                             # schema + Huagang Steel demo tenant
pnpm dev                                                 # http://localhost:3100
```

All demo accounts share the password `FeTrail-Demo-2026!`. The login page lists every account.

| Account | Sees |
|---|---|
| `owner@huagang.demo` | Producer console |
| `supplier@pellet.demo` | Supplier portal |
| `admin@aeiforo.demo` | Platform admin |

## Docs

- [`apps/fe-trail/CONVENTIONS.md`](apps/fe-trail/CONVENTIONS.md) covers the folder map, contracts, and coding rules.
- [`docs/STEEL_PASSPORT_PLAN.md`](docs/STEEL_PASSPORT_PLAN.md) is the product and architecture plan.

## Deploy

The app deploys to Vercel project `fe-trail` in region `sin1`, with root directory `apps/fe-trail`. The required environment variables are listed in `apps/fe-trail/.env.example`.
