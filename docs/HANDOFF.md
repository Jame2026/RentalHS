# RHMS handoff

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Setup](setup.md)

Where work stopped and what to do next. Replace the contents at the end of each work session; history belongs in [CHANGELOG.md](CHANGELOG.md). If this file disagrees with [TASKS.md](TASKS.md), trust TASKS.md.

**Last updated:** 2026-12-23, based on `d29a8a1` plus uncommitted changes

## Current state

- Work is on `docs/organize-markdown`, 19 commits ahead of the local `origin/main` reference at review time.
- G01, G02 and G03 are complete. Every other goal is open, though many are partly built.
- Settings → Inventory settings now manages personal Stock and Assets forms. See [inventory decisions](CONTEXT.md#inventory) and the [changelog](CHANGELOG.md#unreleased). Migration `20261223000200_inventory_catalog` was applied to local RentalHS.
- Field options for stock are committed in `d29a8a1`.
- Finished but uncommitted: asset categories and asset defaults in Field options, **Settings → Document numbering**, saved tenant and contract numbers, and account ledger links on tenant pages. See the [numbering decisions](CONTEXT.md#document-numbering).
- Migrations `20261223000300_asset_categories`, `20261223000400_running_numbers` and `20261223000500_document_numbers` are applied to local RentalHS. They are also uncommitted, so commit them with the code.

## Checks

Run on 2026-12-23 against the uncommitted working tree.

| Check | Scope and result |
|---|---|
| TypeScript and ESLint | Passed for the whole project, with one unused function warning in `src/frontend/features/properties/excel/workbook.ts`. |
| `pnpm exec vitest run` | All 182 tests in 34 files passed. |
| `pnpm exec next build` | Passed. The Prisma generation step of `pnpm build` was not run; it hit a locked Windows engine DLL earlier. |
| Playwright `e2e` project | All 9 tests in the numbering, inventory settings and tenants specs passed. They use demo data. The other browser specs were not run. |
| `pnpm test:db` | Not run because Docker was off. The new [numbering test](../tests/integration/database/document-numbers.test.mjs) and the changed contract and rental tests have no recorded result. |

## Next steps

1. Start Docker and run `pnpm test:db`. It covers the new numbering and is the last open item for G04. It is also pending for G07, G10 and G11. Run `pnpm build` too, then record the results in [TASKS.md](TASKS.md).
2. Verify field options with two properties and separate manager accounts. Check that changing one property's suggestions leaves the other property's choices and all saved stock and asset records unchanged.
3. Run the [G05 acceptance check](TESTING.md) and attach evidence. G05 is the next goal after G04.
4. Continue with the first open goal in [TASKS.md](TASKS.md), using the [goal prompt](PROMPT.md).

## Before you continue

- Read the [known gaps](CONSTRAINTS.md#known-gaps). Row-level security does not protect the application yet, and PostgreSQL does not block overlapping contract dates.
- The [open decisions](CONSTRAINTS.md#open-decisions) need the owner's answer before live billing.
- The naming style for backend files and JSON is [unresolved](CONTEXT.md#unresolved). Keep the existing style for now.
- Start both the API and the frontend. See [Setup](setup.md#local-demo).

## Updating this file

Update the date, commit, state, checks and next steps. List a check as passed only if it ran on the current code. Never include passwords, tokens or tenant data.
