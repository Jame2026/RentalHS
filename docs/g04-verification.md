# G04 interface verification

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Testing](TESTING.md) · [Design](DESIGN.md) · [Changelog](CHANGELOG.md)

2026-12-21 · Node 24, Chromium, production build with synthetic demo data

The [acceptance test](../tests/e2e/interface.spec.ts) completes the payment form using only the keyboard at 360 × 640 and 1440 × 900, in Khmer and English.

- Every control in the form is reachable with Tab, inside the window and uncovered. Button text is not cut off.
- Submitting an empty form explains each field in the page language and returns focus to the first one.
- Escape closes the form and returns focus to the button that opened it.
- Nine pages fit a 360 px screen with no sideways page scroll. Controls stay inside their cards. Wide tables scroll within their card.
- A one-off scan of 12 pages in both themes and languages found no text below 4.5:1 contrast (3:1 for large text) and no form control below 16 px.

| Commands | Result |
|---|---|
| `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Passed |
| `pnpm test` | 75 passed |
| `pnpm exec next build` | Passed |
| `pnpm exec playwright test` | 24 passed |
| `pnpm test:db` | Passed in Docker on 2026-12-24. Before that, the same suites passed on a temporary PostgreSQL 19 server |

The database suite signs in through the changed password form and loads the header's property names from PostgreSQL, so G04 needed it to pass on the Docker PostgreSQL version. It did on 2026-12-24. The payment form in the dashboard still saves nothing; that arrives with G14. Choosing a property in the header arrives with G07.
