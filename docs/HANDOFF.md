# RHMS handoff

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Setup](setup.md)

Where work stopped and what to do next. Replace the contents at the end of each work session; history belongs in [CHANGELOG.md](CHANGELOG.md). If this file disagrees with [TASKS.md](TASKS.md), trust TASKS.md.

**Last updated:** 2026-12-24, based on `ee3689a` plus uncommitted document updates

## Current state

- Work is on `docs/organize-markdown`, 22 commits ahead of the local `origin/main` reference.
- G01 to G04 are complete. Every other goal is open, though many are partly built.
- Committed in `ee3689a`: the Cambodian version (Meter Readings, Invoices, payments in dollars and riel, exchange rate, Khmer names, globe language button), the new look, the password pages and the reset email. See the [decisions](CONTEXT.md#cambodian-version) and the [changelog](CHANGELOG.md#unreleased).
- Migration `20261224000100_khmer_billing` is applied to local RentalHS.
- Local RentalHS has one room with one active contract, no exchange rate and no invoices. A database backup from before the migration is on the owner's computer, outside the repository.

## Checks

Run on 2026-12-24. The globe button came after these runs. It was type checked, linted and clicked both ways on the login page.

| Check | Scope and result |
|---|---|
| TypeScript and ESLint | Passed for the whole project, with one unused function warning in `src/frontend/features/properties/excel/workbook.ts`. |
| `pnpm exec vitest run` | All 189 tests passed. |
| `pnpm exec next build` | Passed. |
| Database suites | All 17 files passed in Docker, run in parallel groups instead of through `pnpm test:db`. Four outdated tests were corrected first. |
| Playwright | 5 tests fail: `form-excel.spec.ts` (1), `interface.spec.ts` (1) and `properties.spec.ts` (3). They failed before this work and expect earlier screens. The rest passed, three of them after a fix and a rerun. |

Nobody has checked the signed-in pages with the owner's own data yet.

## Next steps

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
