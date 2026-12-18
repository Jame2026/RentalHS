# Owner setup

1. Copy .env.example to .env and set DEMO_MODE=false.
2. Set DATABASE_URL to a dedicated PostgreSQL database. Follow the relevant migration steps below.
3. Set AUTH_SECRET to a random secret generated with pnpm exec node -p "require('crypto').randomBytes(32).toString('hex')".
4. Register a GitHub OAuth app with callback http://localhost:3000/api/auth/callback/github and set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET. Set OWNER_GITHUB_ID to the numeric GitHub user ID of the permitted owner. Rotate AUTH_SECRET when changing owners to invalidate prior sessions.
5. Run pnpm dev and sign in. Use the actual HTTPS origin for deployed callbacks. Keep demo mode private since it allows anonymous PDF generation.

PDF generation requires a Node.js host with Playwright Chromium and the regular WOFF2 files from src/frontend/fonts available at runtime. Kantumruy Pro is bundled. Aptos is optional and uses the server's installed face or a fallback when its file is absent. Run pnpm pdf:install on the host. For Linux containers install Chromium system dependencies as well.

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
