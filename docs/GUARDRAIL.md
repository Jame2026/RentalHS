# RHMS guardrails

[Index](../AGENTS.md#document-index) · Related: [Rules](RULES.md) · [Constraints](CONSTRAINTS.md) · [Security](SECURITY.md) · [Testing](TESTING.md) · [Setup](setup.md)

Cheap layers that each catch a different kind of mistake, whether a person or an AI makes it.

## Stacked guardrails

| Guardrail | Tool | Command | What it catches |
|---|---|---|---|
| Types | TypeScript strict mode | `pnpm typecheck` | Wrong data shapes and null mistakes |
| Lint | ESLint | `pnpm lint` | Risky patterns and unused code |
| Format | Prettier | `pnpm format:check` | Inconsistent style and noisy diffs |
| Unit tests | Vitest | `pnpm test` | Broken rules and calculations |
| API, database and page tests | Playwright and Node test runner | `pnpm test:api`, `pnpm test:db`, `pnpm test:e2e` | Regressions across the running system |
| History | Git commits | `git log`, `git revert` | Mistakes that would otherwise be permanent |

[CI](../.github/workflows/check.yml) runs all of these checks on every push and pull request. There are no local Git hooks, so run the relevant ones before pushing. [AGENTS.md](../AGENTS.md#small-tasks) says how much to run for small tasks.

## Enforcement rules

- **Types:** never bypass with `any`, `as unknown as` or `@ts-ignore`. Parse unknown input with Zod.
- **Lint:** fix errors and warnings at the cause. An `eslint-disable` covers one line and states its reason after `--`.
- **Format:** run Prettier on the files you change. Keep bulk formatting in its own commit.
- **Tests:** cover new behavior and bug fixes, including failure paths. Use Vitest for units, Playwright for the API and pages, and the database suite for constraints and transactions. Never skip or weaken a test to make it pass.
- **History:** commit small, logical units that revert cleanly. Never force-push a shared branch or use `--no-verify`.

## Hard security boundaries

- Never commit `.env` files, API keys, passwords or private tokens. Only `.env.example` is tracked, without real values.
- Never run `DROP DATABASE`, `TRUNCATE`, `prisma migrate reset`, `prisma db push --accept-data-loss` or a destructive migration without explicit confirmation. Temporary test databases are exempt.
- Never build SQL by joining strings with input. Use the Prisma client, or `$queryRaw` and `Prisma.sql` templates, which pass values as parameters. Use `Prisma.raw` only for fixed text chosen from a list in the code. Keep `$queryRawUnsafe` and `$executeRawUnsafe` out of `src`.
- Never log passwords, tokens, session IDs or personal data. See [Security](SECURITY.md#controls-to-implement).
- Never change production configuration or merge to `main` without review.

## Security scan

Run `safe-anything . --baseline .safe-anything-baseline.json`. The [baseline](../.safe-anything-baseline.json) hides seven false alarms reviewed on 2026-12-24: five Khmer password labels, the example password in the API docs and the fixed font script. Changing one of those lines reports it again. Add an entry only after checking it, and never for a real secret or a vulnerable package. The two `minio` advisories stay visible; see [Constraints](CONSTRAINTS.md#known-gaps).

## Existing exceptions

Found on 2026-12-23. Do not add to them; remove each entry when it is fixed.

- `pnpm format:check` fails on 19 files, so CI is expected to stop at that step.
- `as unknown as` appears in `prisma/owner-setup.ts` and `tests/unit/organization.test.ts`.
- Most `eslint-disable` comments give no reason. The majority allow a plain `<img>`.
