# Rental House System

The App Router serves the dashboard and API endpoints from src/app. React components in src/frontend use Tailwind CSS, daisyUI, Heroicons, React Hook Form and Recharts. The UI and handlers share Zod validation from src/shared. Server code in src/backend handles Auth.js, Prisma and sample data. next-intl reads the locale cookie through src/i18n and loads messages/en.json or messages/km.json.

A rental represents one uniquely named unit with an optional tenant. Empty tenant names indicate vacancies. Rent is a positive whole USD amount. Monthly rent totals occupied units only. PDF invoices use the current month in Phnom Penh and do not record payment. Lease history, payment tracking and multi-owner access are outside the starter scope.

## Backend

Next.js route handlers delegate to src/backend/modules. The active modules cover GitHub sign-in, dashboard reads, room creation, tenant changes and PDF invoices. Prisma lives in database/prisma.ts. The application still has one property and one authorized owner. The property guard checks the configured property identifier. Supporting multiple properties would also require property ownership and scoped database queries.

PATCH /api/rentals/[id] uses the tenant controller to check permission and read JSON. The service validates the change, then the mapper builds a conditional update for the repository. A stale name or a missing unit returns HTTP 409. Run pnpm test to include the tenant service tests with an in-memory repository substitute.

The other module directories, integration directories and non-invoice template directories reserve future paths. The four job files declare disabled jobs. No scheduler, backups, messages or payment requests run. The pagination and rate limit helpers are available for future endpoints. The rate limiter stores counts in one process only.

## Frontend

The page loads rentals on the server. TanStack Query keeps a shared copy for the dashboard, unit form and tenant drawer. Select a unit number to assign, edit or remove its tenant. Removing a tenant clears the current name and preserves the unit and rent. The owner API checks the previous name before applying changes. Demo updates stay in memory.

Use src/frontend/components for shared controls, layouts and common displays. Keep feature-specific components, hooks, types and API calls under src/frontend/features. The auth, dashboard, rooms, invoices and tenants folders contain the current functionality. Other feature directories reserve space for future modules.
