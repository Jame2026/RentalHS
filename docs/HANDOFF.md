# RHMS handoff

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Changelog](CHANGELOG.md) · [Testing](TESTING.md) · [Setup](setup.md)

Where work stopped and what to do next. Replace the contents at the end of each work session; history belongs in [CHANGELOG.md](CHANGELOG.md). If this file disagrees with [TASKS.md](TASKS.md), trust TASKS.md.

**Last updated:** 2026-12-23, at commit `d5832df`

## Current state

- Work is on `docs/organize-markdown`, 14 commits ahead of `origin/main`. Despite its name, the branch holds application code, including the move to Express.
- G01, G02 and G03 are complete. Every other goal is open, though many are partly built.
- Latest work: sign-up, becoming a property owner, the login page editor, MinIO storage and user administration. See the [changelog](CHANGELOG.md#unreleased).
- Uncommitted: this file, `docs/CONSTRAINTS.md`, `docs/CONTEXT.md`, `docs/GUARDRAIL.md` and their entries in `AGENTS.md`.

## Checks

| Check | Result on 2026-12-23 |
|---|---|
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed with one warning: unused `addSheet` in `src/frontend/features/properties/excel/workbook.ts` |
| `pnpm format:check` | **Failed** on 19 files. CI runs this before the other checks, so it is expected to stop there |
| `pnpm test` | Passed, 174 tests in 31 files |
| `pnpm build` | Not run |
| `pnpm test:db` | Not run |
| `pnpm test:api` and `pnpm test:e2e` | Not run |

## Next steps

1. Run `pnpm format` in its own commit so CI can pass the format step.
2. Run `pnpm build`, then `pnpm test:db`, with Docker started. This is the last open item for G04 and is also pending for G07, G10 and G11. Record the results in [TASKS.md](TASKS.md).
3. Run the [G05 acceptance check](TESTING.md) and attach evidence. G05 is the next goal after G04.
4. Continue with the first open goal in [TASKS.md](TASKS.md), using the [goal prompt](PROMPT.md).

## Before you continue

- Read the [known gaps](CONSTRAINTS.md#known-gaps). Row-level security does not protect the application yet, and PostgreSQL does not block overlapping contract dates.
- The [open decisions](CONSTRAINTS.md#open-decisions) need the owner's answer before live billing.
- The naming style for backend files and JSON is [unresolved](CONTEXT.md#unresolved). Keep the existing style for now.
- Start both the API and the frontend. See [Setup](setup.md#local-demo).

## Updating this file

Update the date, commit, state, checks and next steps. List a check as passed only if it ran on the current code. Never include passwords, tokens or tenant data.
