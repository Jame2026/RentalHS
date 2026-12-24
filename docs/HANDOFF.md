# RHMS handoff

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Setup](setup.md)

Where work stopped and what to do next. Replace the contents at the end of each work session; history belongs in [CHANGELOG.md](CHANGELOG.md). If this file disagrees with [TASKS.md](TASKS.md), trust TASKS.md.

**Last updated:** 2026-12-24, based on `7179589` plus the uncommitted Room Assignments work

## Current state

- Work is on `docs/organize-markdown`, 22 commits ahead of the local `origin/main` reference.
- G01 to G04 are complete. Every other goal is open, though many are partly built.
- Committed in `ee3689a`: the Cambodian version (Meter Readings, Invoices, payments in dollars and riel, exchange rate, Khmer names, globe language button), the new look, the password pages and the reset email. See the [decisions](CONTEXT.md#cambodian-version) and the [changelog](CHANGELOG.md#unreleased).
- Migration `20261224000100_khmer_billing` is applied to local RentalHS.
- The Reports main page, the shared report layout and the three room reports are built and tested but not committed. The local database has their migration, `20261224000500_room_status_history`. See the [decisions](CONTEXT.md#reports).
- Room Assignments is built and tested but not committed. Its two migrations are applied to local RentalHS, without a new backup. See the [decisions](CONTEXT.md#room-assignments).
- Local RentalHS has one room with one active contract, no exchange rate and no invoices. A database backup from before the migration is on the owner's computer, outside the repository.

## Checks

Room Assignments, run on 2026-12-24: type check, lint, build, 194 unit tests, the API and sign-in tests, both `room-assignments` tests, the contract, billing, deposit, rental, property, registration, HG Residence and row-level security database tests, and the `contract-details`, `languages` and `page-routes` browser tests all passed. For Reports, run the same day: type check, build, 202 unit tests, `reports-app`, the sign-in tests, and the rental, assignment, contract, registration, property, HG Residence and row-level security database tests. The whole browser suite last ran before the room reports, with only the five known failures; `reports`, `languages` and `page-routes` were rerun after them. Lint has one error, in `web-adapter.ts`, where a comment that silenced it was removed outside this work. The table below is from before that work and was not all rerun.

| Check | Scope and result |
|---|---|
| TypeScript and ESLint | Passed for the whole project, with one unused function warning in `src/frontend/features/properties/excel/workbook.ts`. |
| `pnpm exec vitest run` | All 189 tests passed. |
| `pnpm exec next build` | Passed. |
| Database suites | All 17 files passed in Docker, run in parallel groups instead of through `pnpm test:db`. Four outdated tests were corrected first. |
| Playwright | 5 tests fail: `form-excel.spec.ts` (1), `interface.spec.ts` (1) and `properties.spec.ts` (3). They failed before this work and expect earlier screens. The rest passed, three of them after a fix and a rerun. |

Nobody has checked the signed-in pages with the owner's own data yet.

## Next steps

1. Wait for the owner's specification of the next report.
1. Set the exchange rate in **Settings → Exchange rate**, then enter readings and generate a first invoice with real data.
2. Decide what the six failing browser tests should expect, then fix them.
3. Email invoices to tenants in their own language, and add the Khmer name to the Excel form on the Properties list.
4. Verify field options with two properties and separate manager accounts.
5. Run the [G05 acceptance check](TESTING.md) and attach evidence, then continue with the first open goal in [TASKS.md](TASKS.md).

## Before you continue

- Read the [known gaps](CONSTRAINTS.md#known-gaps). Row-level security does not protect the application yet, and PostgreSQL does not block overlapping contract dates.
- The [open decisions](CONSTRAINTS.md#open-decisions) need the owner's answer before live billing.
- The naming style for backend files and JSON is [unresolved](CONTEXT.md#unresolved). Keep the existing style for now.
- Start both the API and the frontend. See [Setup](setup.md#local-demo).

## Updating this file

Update the date, commit, state, checks and next steps. List a check as passed only if it ran on the current code. Never include passwords, tokens or tenant data.
