# RHMS development rules

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Design](DESIGN.md) · [Testing](TESTING.md)

## Code boundaries

- Use strict TypeScript and pnpm. Commit the lockfile. Parse unknown inputs with Zod before using them.
- Use Server Components by default. Keep browser interactions in small Client Components. Keep Prisma, secrets and private storage behind server-only modules.
- Register Express endpoints in `src/backend/server/routes.ts` relative to the `/api` mount. Use `adapt()` for Web Request/Response handlers. Keep HTTP translation in handlers, policy and business rules in services, and scoped database operations in repositories.
- Use same-origin paths such as `/api/v1/tenants` in browser clients. Keep the Express origin in server configuration.
- Use `readApi` in Server Components. Keep imports from `src/backend` out of `src/app` and `src/frontend`. Share browser-safe types, schemas and constants through `src/shared`.
- Use Tailwind CSS, daisyUI and Heroicons. Supply both translation keys with every visible label, validation error and document field.

## Data integrity

- Derive access from the authenticated user and current membership. Verify the property of every linked record.
- Store USD cents and whole KHR as integers. Use precise decimal arithmetic for rates and readings. Reject mixed-currency allocations; convert a payment at the invoice's saved rate first.
- Use one transaction for payment, allocations, receipt and audit event. Enforce uniqueness in PostgreSQL and handle retries.
- Preserve issued documents and posted entries. Make corrections through linked adjustments or reversals. Archive occupied inventory only after resolving active commitments.
- Store event timestamps in UTC. Interpret billing dates in Asia/Phnom_Penh.

## Completion

Add automated tests for the changed behavior, including failure paths. Run type checks, lint, applicable tests and build. Review migrations against existing records. Document exceptions and keep unverified items pending.
