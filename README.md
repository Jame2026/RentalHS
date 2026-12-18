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

Kantumruy Pro ships through Fontsource. The app looks for local Aptos Regular and SemiBold, then optional licensed files in public/fonts. Without Aptos it uses fallback fonts. PDF generation uses fonts available on the server.

## Checks

Run pnpm lint, pnpm typecheck, pnpm test and pnpm build. With a demo server running, run node scripts/smoke.mjs. Set APP_URL to override the default localhost URL.