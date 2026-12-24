# RHMS frontend and backend architecture

[Index](../AGENTS.md#document-index) · Related: [Rules](RULES.md) · [Database](DATABASE.md) · [API](API.md) · [Security](SECURITY.md) · [Design](DESIGN.md)

Next.js serves pages on port 5173 and Express 5 listens on `127.0.0.1:5000` by default. Only Express runs the domain services and reads PostgreSQL for web requests. See [Setup](setup.md) for startup and deployment.

| Location | Responsibility |
|---|---|
| src/app/[locale]/(dashboard)/[section]/page.tsx | Shared entry point for sidebar screens. Nested detail routes keep separate pages. |
| src/frontend/lib/server-api.ts | Server-side HTTP reads using the configured Express origin and current session cookie |
| src/app/[locale]/portal | Tenant pages in phase 15 |
| next.config.ts | Forward API and localized print requests to Express |
| src/backend/server/index.ts and app.ts | Start Express, mount the router at `/api`, serve print routes and handle errors |
| src/backend/server/view-routes.ts | Authenticated dashboard reads, form options and viewer state |
| src/backend/server/routes.ts | Register REST, Auth.js, health and legacy endpoints |
| src/backend/server/web-adapter.ts | Convert Express requests to Web requests and send handler responses back through Express |
| src/frontend/components | daisyUI controls, navigation, dialogs and tables |
| src/frontend/features | Domain forms, filters, API clients and query hooks |
| src/backend/modules | Domain services, policies, repositories and response mappers |
| src/backend/integrations | Private files, KHQR, Telegram and email adapters |
| src/backend/jobs | Billing, reminders and retry handling |
| src/shared | Browser-safe schemas, types, constants and pure utilities |
| src/i18n and messages | Locale selection and km/en dictionaries |
| prisma and tests | Schema, migrations, seeds and automated checks |

## Request routing

Browser clients use relative URLs. Next.js rewrites `/api/*` to the same path on `API_URL`. Express dispatches `/api/auth/*` to Auth.js and `/api/v1/*` to application handlers. The adapter runs each handler in its request context, passes route parameters as a promise and preserves separate `Set-Cookie` headers.

Next.js also forwards `/:locale/contracts/:id/agreement/print` and `/:locale/tenants/:id/ledger/print` for `en` and `km`. Express registers these paths outside the API router.

## Example change from screen to database

A staff member opens `/km/tenants`. The shared section route renders the Tenants screen. It requests `/api/v1/rentals` and `/api/v1/unassigned-tenants` in parallel. Express verifies the session, resolves permissions for each query and scopes reads to the permitted properties.

The interactive TenantForm uses React Hook Form and the shared Zod schema. On submit, POST /api/v1/tenants validates again. The service verifies create access and saves the tenant with an audit event. On success, refresh the scoped list. On error, translate the returned code and preserve form inputs.

## Module boundaries

Keep tenant.service.ts, tenant.policy.ts, tenant.repository.ts and tenant.mapper.ts together under src/backend/modules/tenants. Expose a narrow service interface to other modules. Add a controller only when multiple handlers share transport logic.

To add a report, set its entry in [reports.ts](../src/shared/constants/reports.ts), add its query, columns and totals to [report.sources.ts](../src/backend/modules/reports/report.sources.ts), then set `ready` to true. Wrap any new code that changes a room's status in `recordRoomStatus` from [room-status.ts](../src/backend/database/room-status.ts), or the Vacant Room List may show a wrong date. The layout does the sorting, paging, totals, CSV and print. PostgreSQL adds up every figure.

Billing reads signed contract terms and meter data. Payments allocate against issued invoices. Reports read committed entries. Queue external delivery after a successful commit using a transactional outbox. Include property and account scope in private cache keys and clear them on logout.
