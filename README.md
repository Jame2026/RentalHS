# Rental House System

A bilingual Next.js App Router starter for a single rental property owner. Search units, add occupied or vacant units, check monthly rent and occupancy, and download a current-month invoice for an occupied unit.

## Local demo

Use Node.js 24 and pnpm 12.26.0. On a fresh checkout run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm pdf:install
pnpm dev
```

Open http://localhost:3000. Development defaults to demo mode. Changes live in React state and can reset on refresh or navigation. Use sample information only. In production demo mode requires an explicit DEMO_MODE=true.

## Configuration

See [owner setup](docs/setup.md) for PostgreSQL and GitHub login. The [project notes](PROJECT.md) cover architecture and scope.

Kantumruy Pro Regular and SemiBold are bundled in [src/frontend/fonts/kantumruy-pro](src/frontend/fonts/kantumruy-pro), generated from the [Google Fonts variable source](https://github.com/google/fonts/tree/main/ofl/kantumruypro) under the included SIL Open Font License. The app checks for installed Aptos faces and optional web-licensed files in [src/frontend/fonts/aptos](src/frontend/fonts/aptos). English falls back to Arial or the next available font. Restart the server after adding fonts.

## Checks

Run `pnpm lint` and `pnpm typecheck` for static checks. With Docker running and Chromium installed via `pnpm pdf:install`, run `pnpm test:all` to run the unit tests, build the app and execute the integration and browser suites.

| Command | Coverage |
|---|---|
| `pnpm test` or `pnpm test:unit` | Services, calculations, validators and translation catalogs |
| `pnpm test:api` | Demo endpoints and signed-out owner access |
| `pnpm test:integration` | API, authentication and PostgreSQL |
| `pnpm test:e2e` | Five browser specs covering login, tenants, contracts, invoices and payments |

Run `pnpm build` first when running the API or browser suites separately. Playwright starts temporary servers on 127.0.0.1 ports 3147 and 3148 with demo or signed-out settings. It uses dummy credentials and a disabled database URL. Tests stop at the GitHub sign-in and recovery links. Contract and payment pages currently show availability notices, so their browser tests check those notices and portal privacy. Database tests cover the underlying records.

Run `pnpm test:db` with Docker and a generated Prisma client to verify fresh installation, legacy migration, repeated seeds and database relationships. It uses a disposable PostgreSQL 16 container with an ephemeral loopback port and temporary storage.
