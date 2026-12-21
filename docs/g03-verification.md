# G03 authorization verification

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Testing](TESTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

2026-12-19 · Node 24, PostgreSQL 16 in Docker, Chromium

The [HTTP acceptance check](../tests/setup/authorization.mjs) ran against the production build and a fresh database with synthetic Manager A and property B records.

- Manager A was denied reading, changing and exporting a property B tenant.
- Signed-out callers received 401 on rooms, tenants, invoices and every billing endpoint.
- [Handler tests](../src/backend/modules/tenants/tenant.access.test.ts) and [property access tests](../tests/unit/services/property-access.test.ts) cover the 403 and 404 rules.

| Commands | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint`, `pnpm exec prettier --check .` | Passed |
| `pnpm test` | 59 passed |
| `pnpm exec next build` | Passed |
| `pnpm test:db` | 2 passed, including G02, G03, fresh installation, populated upgrade, schema comparison and repeated seed |
| `pnpm exec playwright test` | 15 passed |

`pnpm build` was replaced by `pnpm exec next build` because a running dev server locked the Prisma engine file. No local RentalHS database was used. Open decisions: owner and manager differ only in billing:configure, one role per property, and staff cannot read invoices or export PDFs.
