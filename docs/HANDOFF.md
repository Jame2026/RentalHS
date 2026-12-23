# RHMS handoff

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Setup](setup.md)

Where work stopped and what to do next. Replace the contents at the end of each work session; history belongs in [CHANGELOG.md](CHANGELOG.md). If this file disagrees with [TASKS.md](TASKS.md), trust TASKS.md.

**Last updated:** 2026-12-23, based on `66b2293`

## Current state

- Work is on `docs/organize-markdown`, 18 commits ahead of the local `origin/main` reference at review time.
- G01, G02 and G03 are complete. Every other goal is open, though many are partly built.
- Settings → Inventory settings now manages personal Stock and Assets forms. See [inventory decisions](CONTEXT.md#inventory) and the [changelog](CHANGELOG.md#unreleased). Migration `20261223000200_inventory_catalog` was applied to local RentalHS.
- Pending changes add Field options to Inventory settings. Storage locations, suppliers, stock categories, subcategories, units and brands use the existing settings table. No migration is required.

## Checks

These results cover the inventory work on 2026-12-23. Other files changed concurrently. Full repository checks remain pending.

| Check | Scope and result |
|---|---|
| TypeScript and ESLint | Typecheck and targeted lint passed during implementation. |
| Focused Vitest run | 17 tests passed across inventory choices, inventory forms, stock and asset schemas. |
| `node --test tests/integration/database/inventory.test.mjs` | Passed on fresh and upgraded Docker databases before the settings changes. |
| `pnpm exec next build` | Passed with the settings route. The separate Prisma generation step encountered a locked Windows engine DLL, so the full build script remains unverified. |
| `pnpm exec playwright test --project=e2e tests/e2e/inventory-settings.spec.ts` | Both demo tests passed for templates and field options. Database persistence and access across properties remain unverified for field options. |

## Next steps

1. Verify field options with two properties and separate manager accounts. Check that changing one property's location suggestions leaves the other property's choices and all saved stock records unchanged.
2. Run `pnpm build`, then `pnpm test:db` with Docker running. The full PostgreSQL suite is the last open item for G04 and is also pending for G07, G10 and G11. Record the results in [TASKS.md](TASKS.md).
3. Run the [G05 acceptance check](TESTING.md) and attach evidence. G05 is the next goal after G04.
4. Continue with the first open goal in [TASKS.md](TASKS.md), using the [goal prompt](PROMPT.md).

## Before you continue

- Read the [known gaps](CONSTRAINTS.md#known-gaps). Row-level security does not protect the application yet, and PostgreSQL does not block overlapping contract dates.
- The [open decisions](CONSTRAINTS.md#open-decisions) need the owner's answer before live billing.
- The naming style for backend files and JSON is [unresolved](CONTEXT.md#unresolved). Keep the existing style for now.
- Start both the API and the frontend. See [Setup](setup.md#local-demo).

## Updating this file

Update the date, commit, state, checks and next steps. List a check as passed only if it ran on the current code. Never include passwords, tokens or tenant data.
