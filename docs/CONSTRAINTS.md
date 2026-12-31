# RHMS constraints

[Index](../AGENTS.md#document-index) · Related: [Rules](RULES.md) · [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Setup](setup.md)

What the system must not break, what it cannot do yet and what still needs a decision. [RULES.md](RULES.md) covers how to write code. The linked documents hold the detail; update them first, then this summary.

## Fixed constraints

Change these only with the owner's approval.

| Area | Constraint | Detail |
|---|---|---|
| Processes | Next.js serves pages and Express serves the API. Only Express reads PostgreSQL for web requests. | [Architecture](ARCHITECTURE.md) |
| Property scope | The server checks membership and the property of every linked record. Super Admin alone grants no property data. | [Security](SECURITY.md#proposed-access-matrix) |
| Money | USD cents and whole KHR, stored as integers. One currency per invoice. No mixed-currency allocations: riel paid on a dollar invoice is stored in dollars at the invoice's saved rate, with the riel received beside it. | [Database](DATABASE.md#integrity-checks) |
| History | Issued invoices and posted entries are never edited. Corrections are linked adjustments or reversals. | [Rules](RULES.md#data-integrity) |
| Billing | One regular invoice per contract and month. | [Database](DATABASE.md#integrity-checks) |
| Occupancy | One active contract per room, with no overlapping dates. | [Known gaps](#known-gaps) |
| Time | Timestamps are UTC. Billing dates use Asia/Phnom_Penh. | [Rules](RULES.md#data-integrity) |
| Language | Every visible label, error and document field exists in Khmer and English. | [Design](DESIGN.md#typography-and-language) |
| Private files | Tenant photos and agreements stay outside the web root and are served only after a permission check. | [Security](SECURITY.md#controls-to-implement) |

## Limits

| Item | Limit |
|---|---|
| Signed contract copy | 10 MB |
| Login page picture | 5 MB, JPG, PNG or WebP |
| Tenant or user photo | 2 MB, JPG or PNG |
| Uploaded room photo | 2 MB each and 9 MB per save, JPG or PNG. The form shrinks photos to 1600 px first |
| Property or room workbook | 2 MB, XLSX |
| Session | 8 hours, or 30 days with Remember me |
| Invitation link | 48 hours, single use |

## Environment

- Node.js 24 and pnpm 12.26.0.
- PostgreSQL integration tests need Docker.
- PDF generation needs Playwright Chromium on the API host.
- Public sign-up and agreement emails need SMTP.
- Login page uploads need MinIO. Agreements and tenant photos stay in `STORAGE_DIR` until MinIO has HTTPS and an access key limited to its bucket.

See [Setup](setup.md) for configuration.

## Known gaps

- **Row-level security is opt-in.** Without `DATABASE_APP_URL` the application connects as the table owner, which bypasses the policies. Even with it, public pages, sign-in, recovery and jobs stay on the owner login, so application checks remain required. See [Database](DATABASE.md#row-level-security).
- **Overlapping contract dates exclusion constraint is pending live verification.** Migration [`20261231000500_contracts_no_overlap`](../prisma/migrations/20261231000500_contracts_no_overlap/migration.sql) adds a GiST range exclusion constraint (`daterange("start_date", "end_date", '[)')`) for `active` and `scheduled` contracts. Apply and verify it against PostgreSQL (with `btree_gist` available) when Docker is running.
- **Invoices cannot be emailed to tenants yet.** Download the PDF instead.
- **A deleted room with history keeps its number.** The unique index on rooms also covers archived ones, and no screen restores them.
- **The Excel form on the Properties list has no Khmer name.** Importing one leaves it empty. The v4 workbook in Property records has it.
- **Google and Apple sign-in are untested** against the real providers.
- **Two packages used by `minio` 8.0.7 have open advisories.** They are `decode-uri-component` 0.2.2 and `stream-json` 1.9.1. The app never runs the affected code: `minio` only builds query strings and loads only the JSON Lines parser. Do not override them; the fixed versions are ES modules that `minio` cannot load correctly. Upgrade `minio` when a newer release drops them. Checked on 2026-12-24.

## Open decisions

Confirm these with the owner before live billing. Keep unapproved automatic fees off.

- Exchange rate source. The owner types it; amounts round half up to the cent or riel
- Mid-month proration
- Due dates and late fees
- Deposit deductions
- Agreement wording, checked against local law
- Retention and deletion of identity documents
- Permitted font files

Sources: [Project](PROJECT.md#decisions-before-live-billing), [Tasks](TASKS.md) and [Security](SECURITY.md#incident-checklist).
