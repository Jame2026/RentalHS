# RHMS change history

## Unreleased

### G02 · Authentication

2026-12-18

- Added bilingual [password forms](src/frontend/features/auth/PasswordForm.tsx), [Auth.js sessions](src/backend/auth/auth.config.ts), single-use recovery and administrator disabling via the [account API](API.md).
- The [migration](prisma/migrations/20261218000300_account_security/migration.sql) adds nullable password and disable fields, throttle records and expiry indexes. Existing accounts require a fresh sign-in. Rental balances are unchanged.
- Documented [database and mail setup](docs/setup.md) and [acceptance results](docs/g02-verification.md). For rollback, suspend access, preserve disabled-account restrictions and restore a verified matching application and database backup before reopening access.

### G01 · Foundation tooling

2026-12-18 · 0.1.0 development candidate

- Added [Vitest](vitest.config.mts) for unit and policy tests, [Prettier configuration](.prettierrc.json) and a [CI formatting check](.github/workflows/check.yml). Documented [local startup and verification](docs/setup.md).
- Strengthened the empty PostgreSQL installation check with migration status, seed and table assertions. No application schema or production data changes were required.
- [Clean checkout evidence](docs/g01-verification.md) records a successful production build and 34 passing tests.
- To roll back, restore the previous package manifest and lockfile, test imports, tooling configuration and workflow together, then run `pnpm install --frozen-lockfile`. No database rollback is needed.

### 2026-12-18 · Planning baseline

- Documented 27 goals, 15 phases and the MVP rental cycle.
- Selected TypeScript, Next.js, PostgreSQL, Prisma, Tailwind CSS, daisyUI and Heroicons.
- Defined Khmer-first screens with Kantumruy Pro and English text with Aptos Regular and SemiBold.
- Drafted data constraints, REST examples, permissions and acceptance scenarios.

This entry covers documentation only. Application implementation, test execution and deployment remain pending.

## Future entries

Add the newest change first. Include the release date, version, goal IDs, user-visible changes, migration impact, test evidence and rollback instructions. Record a release only after deployment is verified.
