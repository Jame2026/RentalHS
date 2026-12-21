# G02 authentication verification

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Testing](TESTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

2026-12-18 · Node 24, PostgreSQL 16 in Docker, Chromium

The [acceptance scenario](../tests/setup/authentication.mjs) used a synthetic owner and administrator, an English desktop window, a Khmer mobile viewport and a local delivery receiver.

- The owner signed in and received 403 when attempting to disable the administrator.
- A successful password reset revoked the old session. Submitting the same token again returned 400. The new password worked and signing out removed the session row.
- The administrator disabled the signed-in owner twice. Both calls returned 204 and produced one audit event in total. The existing browser received 401 on the rooms API and a null session. A new sign-in failed.

| Commands | Result |
|---|---|
| `pnpm typecheck`, `pnpm format:check`, `pnpm build` | Passed |
| `pnpm lint` | No errors. The password form passed a focused ESLint recheck after documenting its full reload on account change. |
| `pnpm test` | 21 passed |
| `pnpm test:db` | One combined test passed, including G02, fresh installation, populated upgrade, schema comparison and repeated seed |
| `pnpm exec playwright test` | 13 passed |

No live GitHub OAuth, external mail delivery or local RentalHS database was used. Dashboard access remains limited to the configured owner pending G03.
