# Rental House System

The App Router serves the dashboard and API endpoints from src/app. React components in src/frontend use Tailwind CSS, daisyUI, Heroicons, React Hook Form and Recharts. The UI and handlers share Zod validation from src/shared. Server code in src/backend handles Auth.js, Prisma and sample data. next-intl uses the English or Khmer URL prefix and falls back to the locale cookie for unprefixed requests.

## Translations

English and Khmer messages live in matching feature files under `messages/en/` and `messages/km/`. The loader in `src/i18n/messages.ts` merges the ten files for the requested locale. Each key must be unique across files in a locale. Add translations to the same section in both languages and preserve placeholders such as `{tenant}` and `{unit}`. Run `pnpm test` to check the catalogs.

## Routes

The root opens the localized dashboard. Use /en or /km before /dashboard, /rooms, /invoices, /tenants, /tenants/create, /tenants/[id] and /tenants/[id]/edit. Tenant IDs are unit IDs. The login and recovery pages use GitHub. Portal pages and unfinished dashboard sections display localized availability notices. Portal pages do not load owner data.

Auth.js stays at /api/auth. The frontend uses /api/v1/rooms for unit creation, /api/v1/invoices for PDF generation and /api/v1/tenants/[id] for tenant changes. The original /api/rentals and /api/invoice routes remain available.

| Method | Path | Purpose |
|---|---|---|
| GET | /api/v1/rooms | List all units |
| GET | /api/v1/tenants | List occupied units |
| GET | /api/v1/tenants/[id] | Read one occupied unit |
| POST | /api/v1/tenants | Assign a vacant unit using id and tenant |
| PATCH | /api/v1/tenants/[id] | Change the name using previous and tenant |
| DELETE | /api/v1/tenants/[id] | Clear the assignment using previous |

Send JSON for writes. Demo reads return sample records and demo edits stay in the browser until a full reload, including a language switch. Other v1 directories reserve paths for future APIs. Run `pnpm test:all` to exercise the routes and database in isolation.

A rental represents one uniquely named unit with an optional tenant. Empty tenant names indicate vacancies. Rent is a positive whole USD amount. Monthly rent totals occupied units only. PDF invoices use the current month in Phnom Penh and do not record payment. Lease history, payment tracking and multi-owner access are outside the starter scope.

## Shared code

Keep browser-safe Zod schemas in src/shared/schemas and derive input types from them. The room and tenant schemas serve both forms and API handlers. The auth schema extracts GitHub account identifiers. The server alone checks the owner ID and grants permissions. Demo invoices use room data while persistent invoice requests use the unit ID.

The property, contract, utility and payment schemas describe inputs for future modules. Currency types include USD and KHR. The current rent field remains whole USD. Contract dates use YYYY-MM-DD. Utility readings cover water and electricity.

Use src/shared/constants for locale, currency, permission and status values. The status definitions in enums use typed constant objects so Node can run the TypeScript tests directly. The shared date helpers use Phnom Penh time. Khmer digit conversion returns strings to preserve leading zeros and punctuation.

## Backend

Next.js route handlers delegate to src/backend/modules. The active modules cover GitHub sign-in, dashboard reads, room creation, tenant changes and PDF invoices. Prisma lives in database/prisma.ts. The database supports multiple properties per user. The app scopes room access to the default property and owner, and new rooms use the default floor. Auth.js still uses GitHub and JWT sessions. The database authorization tables mirror the initial role configuration. Server code enforces the current permissions.

The database stores tenants separately from rooms. An active contract connects each occupied room to one or more tenants. The single-name dashboard displays the primary tenant and declines changes to joint contracts. Removing an occupant terminates the active contract and retains its tenant links. Room IDs remain the identifiers for the existing assignment API. PDF downloads still render from current room details. Billing, payments and receipts have relational storage but no automated posting workflow.

PATCH /api/rentals/[id] uses the tenant controller to check permission and read JSON. The service validates the change, then the mapper builds a conditional update for the repository. A stale name or a missing unit returns HTTP 409. Run pnpm test to include the tenant service tests with an in-memory repository substitute.

The other module directories, integration directories and non-invoice template directories reserve future paths. The four job files declare disabled jobs. No scheduler, backups, messages or payment requests run. The pagination and rate limit helpers are available for future endpoints. The rate limiter stores counts in one process only.

## Frontend

The page loads rentals on the server. TanStack Query keeps a shared copy for the dashboard, unit form and tenant drawer. Select a unit number to assign, edit or remove its tenant. Removing a tenant clears the current name and preserves the unit and rent. The owner API checks the previous name before applying changes. Demo updates stay in memory.

Use src/frontend/components for shared controls, layouts and common displays. Keep feature-specific components, hooks, types and API calls under src/frontend/features. The auth, dashboard, rooms, invoices and tenants folders contain the current functionality. Other feature directories reserve space for future modules.
