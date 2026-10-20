# Gooby · Sanal Marketim

Turkish grocery storefront and staff dashboard with a standalone Cloudflare Worker, Supabase Auth/PostgreSQL and iyzico hosted checkout. The original Sites preview remains available as a separate, explicitly local demo.

## Start here

- [Deployment guide — Russian](docs/DEPLOY_RU.md)
- [Kurulum rehberi — Türkçe](docs/DEPLOY_TR.md)
- [Payment and operations acceptance](docs/OPERATIONS.md)
- [Environment variable names](env.standalone.example)
- [Database migration](supabase/migrations/20261020181928_gooby_commerce.sql)

**Current release (20 October 2026):** GitHub Actions has successfully deployed `gooby-market` with the `GOOBY_MEDIA` R2 binding. The active Gooby Supabase project is `gooby-eu` (`zjbhktwyjkataxgtsvta`), Ireland (`eu-west-1`); its commerce migration has been applied. The former Sydney project is paused. Cloudflare runtime secrets are present, but encrypted values cannot be independently verified. Owner account, Auth redirect URLs/SMTP, and iyzico sandbox acceptance remain pending. Live sales remain disabled.

## Architecture

| Component | Location | Responsibility |
|---|---|---|
| Storefront and staff UI | `standalone/`, `app/components/` | Static React/Vite app served through Cloudflare assets |
| API | `worker/` | Session validation, bounded requests, schema validation, staff operations |
| Database | `supabase/migrations/` | RLS, protected roles, authoritative prices, atomic stock reservations, orders |
| Payments | `worker/iyzico.ts` | Signed hosted Checkout Form initialization, callback and V3 webhook verification, reconciliation |
| Photos | optional `GOOBY_MEDIA` R2 binding | Staff uploads of JPG/PNG/WebP; URL references in database |
| Preview | `app/`, Sites build config | Existing browser-local demo; cannot accept live orders |

Only server code uses the service role. Browser roles cannot mutate commerce tables or call privileged RPCs. Worker sessions are verified using Supabase `/auth/v1/user`, not trusted client metadata. Staff membership is stored in a protected table.

Payments are initiated from a database-priced order. Stock is reserved transactionally; retries use the same idempotency key. A browser redirect never establishes payment success. Approved payments can enter fulfilment. Fraud review, late success and required refunds remain separate states. Card numbers and identity numbers are not stored in the application database.

The initial production catalogue is empty. Add shop-approved products/prices/stock through the admin; preview images and prices are examples. The old Gooby mobile backend is not connected.

## Development

Node 24; pnpm **11.25.0**. Dependencies are pinned with a lockfile and a seven-day minimum release age.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test:backend
pnpm build:standalone
pnpm exec wrangler deploy --dry-run --config wrangler.standalone.jsonc
```

For an authenticated local integration run, set ignored `.dev.vars`, build the static app and run `pnpm exec wrangler dev --config wrangler.standalone.jsonc`. Use a separate test Supabase project and sandbox merchant credentials; change the explicit allowed origin only for that local environment. The deployed origin requires HTTPS.

GitHub Actions runs type checking, commerce/database/payment tests, static build and Worker bundle validation. Cloudflare deployment is manual via the `Deploy Gooby to Cloudflare` workflow, with the same checks before deploy.

## Verification scope

SQL behavior is executed against PGlite/PostgreSQL locally, including role isolation, transaction rollback, stale stock edits, repeated callbacks and late payment handling. Provider HTTP calls are mocked to test signature and amount validation. This is not a production load test or a completed iyzico sandbox acceptance test. See `docs/OPERATIONS.md` for the remaining real-service checks.

## Assets

See [asset documentation](docs/ASSETS.md) and [source references](docs/asset-sources.json). Original product images remain included. Production catalogue content must be approved by the shop owner.
