# G01 · Foundation acceptance

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Testing](TESTING.md) · [Changelog](CHANGELOG.md) · [Setup](setup.md)

**Passed on 2026-12-18** against the [G01 scenario](TESTING.md#acceptance-matrix). Codex ran the checks locally on Windows with Node.js 24.22.1, pnpm 12.26.0, Next.js 16.5.3, Prisma 6.19.3 and Docker PostgreSQL 16 Alpine.

## Candidate

The working files based on `bb8387a` were copied into a temporary local Git repository, including untracked project files and excluding ignored artifacts. A separate clone of that snapshot started with a clean index and no node_modules, .next or .env. The tree ID before recording this evidence was `5470a926fff45398e77b199893e23f0a340d50c2`. This is a local snapshot identifier. The source branch was unchanged.

## Results

| Check | Expected | Observed |
|---|---|---|
| `pnpm install --frozen-lockfile` | Install with the supplied lockfile | Passed using the local pnpm cache, 489 packages |
| `pnpm db:generate` | Generate a fresh Prisma client | Passed |
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | No formatting, lint or type errors | All passed |
| `pnpm test:all` · Vitest | Unit and policy checks pass | 20 passed across 9 files |
| Production build | Next.js compiles and generates routes | Passed |
| Empty PostgreSQL database | Deploy both migrations, verify status and seed | Up to date, 34 application tables, 1 property, 4 role permissions, 0 rooms and 0 tenants |
| Populated PostgreSQL database | Upgrade the original Rental fixture and preserve its records | Passed with no Prisma schema drift. Repeat seeds, competing assignments and billing relationships passed |
| Playwright | API, signed-out access and bilingual browser flows pass | 4 API, 2 authentication and 7 browser tests passed, including Khmer fonts and PDF download |
| `git status --porcelain` | No changes in the clone after verification | Empty |

The database cases run together as one integration test. **34 tests passed in total.** See the [database fixture](../tests/setup/database.mjs), [database assertions](../tests/integration/database/rentals.test.mjs), [Vitest configuration](../vitest.config.mts) and [setup instructions](setup.md). The run used synthetic data, an isolated database and local web servers. Hosted CI, live GitHub OAuth and deployment were outside this check.
