# RHMS setup

## Local demo

Use Node.js 24 and pnpm 12.26.0. From a fresh checkout, run the following in the repository root.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm pdf:install
pnpm dev
```

Without a local environment file, development uses synthetic records. Open [Khmer](http://localhost:3000/km/dashboard) or [English](http://localhost:3000/en/dashboard). Demo edits reset on reload. Use the owner setup below for persistent records.

## Development checks

- `pnpm format` applies Prettier to source and configuration. `pnpm format:check` checks without writing. Generated files, migrations, the lockfile and Markdown are excluded.
- `pnpm lint` and `pnpm typecheck` run ESLint and TypeScript.
- `pnpm test` runs Vitest once. `pnpm test:watch` reruns unit tests as files change.
- `pnpm test:all` runs Vitest, the production build, PostgreSQL integration and all Playwright projects. Start Docker first. Playwright starts local servers on ports 3147 and 3148. The database test uses an ephemeral PostgreSQL 16 container independent of your configured database.
- Run `pnpm build` and install Playwright Chromium before running `pnpm test:db` separately. The G02 check starts the built app on port 3149 and a temporary loopback mail receiver.

## Owner setup

1. Copy .env.example to .env and set DEMO_MODE=false.
2. Set DB_HOST, DB_PORT, DB_NAME (for example `RentalHS`), DB_USER and DB_PASSWORD for a dedicated PostgreSQL database. The login must exist in PostgreSQL and have permission to create tables for migrations. Keep the password in the ignored .env file. A complete DATABASE_URL takes precedence over these fields. Follow the relevant migration steps below.
3. Set AUTH_SECRET to a random secret generated with pnpm exec node -p "require('crypto').randomBytes(32).toString('hex')".
4. For GitHub access, register a GitHub OAuth app with callback http://localhost:3000/api/auth/callback/github and set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET. Set OWNER_GITHUB_ID to the numeric GitHub user ID of the permitted owner. Rotate AUTH_SECRET when changing owners to invalidate prior sessions.
5. Run pnpm dev and sign in. Use the actual HTTPS origin for deployed callbacks. Keep demo mode private since it allows anonymous PDF generation.

PDF generation requires a Node.js host with Playwright Chromium and the regular WOFF2 files from src/frontend/fonts available at runtime. Kantumruy Pro is bundled. Aptos is optional and uses the server's installed face or a fallback when its file is absent. Run pnpm pdf:install on the host. For Linux containers install Chromium system dependencies as well.

## Password access

The PostgreSQL login is separate from application accounts. The seed leaves the owner without a password. For password access, an administrator must first verify the owner's email and provision its lowercase address and verification timestamp on `default-owner`. Use Forgot password to set the initial password. Only that owner can access the dashboard pending G03. No super administrator is granted by default.

Set AUTH_URL to the exact application origin. Configure RECOVERY_DELIVERY_URL with a trusted HTTPS mail service and RECOVERY_DELIVERY_SECRET with its bearer secret. The service receives a JSON POST containing `email`, `token` and `expires`. Send a link to `/en/reset-password#token=<token>` or `/km/reset-password#token=<token>` on the application origin. Keep the token out of logs. Links expire after 15 minutes. Without delivery configuration the request still returns 202 and sends nothing.

## Empty database

Use Node.js 24 and run these commands from the repository root.

```sh
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The migrations create a default owner, property and floor. The repeatable seed adds the owner role, four permissions, a standard room type and initial settings. It creates no login credentials or sample tenants. GitHub sign-in still checks OWNER_GITHUB_ID.

## Upgrade from the original Rental table

Back up the database, stop application writes and test the upgrade on a copy. Only use the following baseline command if the database matches prisma/migrations/20261218000100_baseline/migration.sql and has no Prisma migration history. For a database with custom tables or migrations, reconcile its history first.

```sh
pnpm db:generate
pnpm exec prisma migrate resolve --applied 20261218000100_baseline
pnpm db:migrate
pnpm db:seed
```

The core migration preserves IDs, unit names, positive rents and creation timestamps. It places all rooms on floor 1 of the default property. Each nonempty tenant name becomes a separate tenant and active contract. Verify the inferred start dates, which use the original creation timestamps interpreted as UTC and converted to Phnom Penh dates. Vacant rooms have no active contract.

Use migrations for all installations. The schema push command skips data conversion, check constraints and the partial unique indexes for active contracts and primary tenants.
