# RHMS change history

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Roadmap](ROADMAP.md) · [Goals](GOALS.md) · [Testing](TESTING.md)

## Unreleased

### G04 · Interface

2026-12-21

- Every form now shows an error beside the field that needs fixing, in Khmer or English, through one [form field](../src/frontend/components/ui/FormField.tsx). This covers sign-in, recovery, rooms, tenants and both payment forms.
- The [header](../src/frontend/components/layouts/HeaderContext.tsx) names the property in use and the open section. Accounts with several properties see a count. Choosing one arrives with G07.
- Added a skip link. Closing a dialog returns focus to the button that opened it.
- Fixed dark mode, which followed the operating system in places and left ledger totals unreadable. Status, link and helper text now reaches 4.5:1 contrast in both themes. Form controls use 16 px text.
- Fixed the billing page overflowing at 360 px and the Maintenance icon crossing its card.
- No migration. Stored data and balances are unchanged. To roll back, restore the previous build. See the [evidence](g04-verification.md).

### Local port

2026-12-21

- `pnpm dev` and `pnpm start` use port 5173. Set AUTH_URL to `http://localhost:5173` and update the GitHub OAuth callback.

### Documentation layout

2026-12-21

- Moved the planning and design documents from the repository root into `docs/`. [AGENTS.md](../AGENTS.md) stays at the root as the entry point and indexes them. Every document links to its related documents. No application or data changes.

### G13 · Monthly billing (in progress)

2026-12-19

- Added the [Generate Monthly Billing page](../src/frontend/features/billing/BillingPage.tsx) with period and property filters, four summary cards, a selectable billable-contracts table, statement and automation panels, preview, confirmation, result and overdue-penalty dialogs, in Khmer and English.
- Added the [billing module](../src/backend/modules/billing) and nine `/api/v1/billing` endpoints, documented in Swagger. Amounts are calculated on the server with BigInt minor units and half-up rounding per line. The reference case bills $168.50, or 674,000៛ at 4,000.
- The [billing migration](../prisma/migrations/20261219000300_billing/migration.sql) converts invoice totals to `total_minor`, adds the billing period with one regular invoice per contract and month, recurring contract fees, approved tenant charges, meter installation dates, item amounts and duplicate keys, CHECK constraints and an invoice-number sequence. Existing totals are converted, not dropped. The local database held no invoices.
- Each contract is locked, recalculated and compared with its previewed total inside its own transaction. Concurrent runs create one invoice and a failure rolls back that invoice only. Penalties need an approved rule in settings and apply once per invoice and month. Advance payments apply only when the billing policy allows it.
- Added the invoices:read, penalties:apply and billing:configure permissions. Staff no longer see billing figures.
- Verified: 59 unit tests, the PostgreSQL billing suite, 15 Playwright tests and `next build`. Email, Telegram and the automation scheduler are not connected; the page says so.

### G04–G06 · Dashboard shell and overview (in progress)

2026-12-19

- Added the owner [shell](../src/frontend/components/layouts/DashboardLayout.tsx): dark sidebar with grouped Heroicons navigation, a collapsible 72 px rail remembered in a cookie, a mobile drawer, and a [top bar](../src/frontend/components/layouts/TopNavbar.tsx) with tenant search, Record Payment, language, theme, notifications and account menu. The purple and emerald daisyUI theme lives in [globals.css](../src/frontend/styles/globals.css) and [tokens.css](../src/frontend/styles/tokens.css).
- Rebuilt the [dashboard](../src/frontend/features/dashboard/DashboardOverview.tsx) with four financial cards, eight clickable room and tenant figures, four Recharts charts and five searchable, filterable, paginated tables. Room counts are live and scoped to the caller's `rooms:read` properties. Add Tenant, Assign Room and Generate Billing respect `tenants:update` and `invoices:generate`.
- Financial figures, charts, tables and notifications come from [sample data](../src/backend/modules/dashboard/dashboard.sample.ts) and are labelled as such until invoices and payments are stored. Record Payment validates its form but saves nothing. No stored data or balances change.
- Khmer is now the default locale. All new text is in the `shell` and `dashboard` message files in both languages. Dates show DD/MM/YYYY in Asia/Phnom_Penh. Menu entries for later modules open a placeholder page.
- Verified: typecheck, lint, Prettier, 41 unit tests, 13 Playwright tests, `next build`, and a scripted walkthrough of every dashboard interaction at 1440, 1024, 768 and 390 px in both locales with no overflow or page errors.

### G03 · Authorization

2026-12-19

- Added property [memberships](../prisma/migrations/20261219000200_memberships/migration.sql) with owner, manager and staff roles and a [permission matrix](../src/shared/constants/permissions.ts). The migration adds the three roles and gives each property owner an owner membership, so existing access is unchanged. Balances are unchanged.
- Tenant reads, changes and invoice PDFs now resolve the caller's properties on the server and scope the [repository](../src/backend/database/rentals.ts) to them. Out-of-scope records return 404. A permission held in no property returns 403. Any active account may now sign in.
- [Handler acceptance tests](../src/backend/modules/tenants/tenant.access.test.ts) show Manager A cannot read, change or export a property B tenant. The [HTTP check](../tests/setup/authorization.mjs) passed in the database suite on 2026-12-19 ([evidence](g03-verification.md)). To roll back, restore the previous build, then drop the memberships table.

### G02 · Owner account setup

2026-12-19

- Added [`pnpm owner:setup`](../prisma/owner-setup.ts) to set the owner's email, phone and password at a hidden, confirmed prompt and grant the super administrator role. See [setup](setup.md#password-access).
- Lowered the [password minimum](../src/shared/schemas/auth.schema.ts) from 15 to 6 characters for sign-in, reset and owner setup, at the owner's request. Existing passwords still work.
- The [migration](../prisma/migrations/20261219000100_user_phone/migration.sql) adds a nullable `phone` text column to users. Existing rows and balances are unchanged. To roll back, drop the column after restoring the previous application build.

### G02 · API docs

2026-12-19

- Added a [Swagger UI and OpenAPI 3.1 document](../src/backend/modules/docs/openapi.ts) for testing the recovery, reset, session and account disabling endpoints. Production serves it only when `API_DOCS=true`. See [setup](setup.md#api-docs). No database changes.

### G02 · Authentication

2026-12-18

- Added bilingual [password forms](../src/frontend/features/auth/PasswordForm.tsx), [Auth.js sessions](../src/backend/auth/auth.config.ts), single-use recovery and administrator disabling via the [account API](API.md).
- The [migration](../prisma/migrations/20261218000300_account_security/migration.sql) adds nullable password and disable fields, throttle records and expiry indexes. Existing accounts require a fresh sign-in. Rental balances are unchanged.
- Documented [database and mail setup](setup.md) and [acceptance results](g02-verification.md). For rollback, suspend access, preserve disabled-account restrictions and restore a verified matching application and database backup before reopening access.

### G01 · Foundation tooling

2026-12-18 · 0.1.0 development candidate

- Added [Vitest](../vitest.config.mts) for unit and policy tests, [Prettier configuration](../.prettierrc.json) and a [CI formatting check](../.github/workflows/check.yml). Documented [local startup and verification](setup.md).
- Strengthened the empty PostgreSQL installation check with migration status, seed and table assertions. No application schema or production data changes were required.
- [Clean checkout evidence](g01-verification.md) records a successful production build and 34 passing tests.
- To roll back, restore the previous package manifest and lockfile, test imports, tooling configuration and workflow together, then run `pnpm install --frozen-lockfile`. No database rollback is needed.

### 2026-12-18 · Planning baseline

- Documented 27 goals, 15 phases and the MVP rental cycle.
- Selected TypeScript, Next.js, PostgreSQL, Prisma, Tailwind CSS, daisyUI and Heroicons.
- Defined Khmer-first screens with Kantumruy Pro and English text with Aptos Regular and SemiBold.
- Drafted data constraints, REST examples, permissions and acceptance scenarios.

This entry covers documentation only. Application implementation, test execution and deployment remain pending.

## Future entries

Add the newest change first. Include the release date, version, goal IDs, user-visible changes, migration impact, test evidence and rollback instructions. Record a release only after deployment is verified.
