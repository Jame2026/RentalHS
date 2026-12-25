# RHMS context budget

[Index](../AGENTS.md#document-index) · Related: [Handoff](HANDOFF.md) · [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Guardrails](GUARDRAIL.md)

How a coding agent keeps a long session accurate, and the decisions it must carry forward. Check usage with `/context`.

## Budget

| Context used | What to do |
|---|---|
| Up to 60% | Work normally. Read only the documents and file sections the request touches. |
| 60% (soft limit) | Summarize resolved discussions, old tool output and finished file reads. Stop printing raw logs; filter them first. |
| 80% (hard limit) | Start no new sub-tasks. Bring the current edit to a safe state, update [HANDOFF.md](HANDOFF.md) and any verified items in [TASKS.md](TASKS.md), then compact or open a fresh session. |

An agent may be unable to see its exact usage or run `/compact` itself. It then updates the handoff and asks the user to run it.

## What to keep

- **Always keep:** the rules in [AGENTS.md](../AGENTS.md), [CONSTRAINTS.md](CONSTRAINTS.md) and [GUARDRAIL.md](GUARDRAIL.md), the state in [HANDOFF.md](HANDOFF.md) and [TASKS.md](TASKS.md), exact error messages still being worked on, active decisions and anything the user asked for or ruled out. Reread a file if its content was lost.
- **Safe to drop:** terminal logs once the cause is known, verified diffs and abandoned approaches. Keep one line on why an approach failed so it is not tried again.

## Key decisions

- Use pnpm only. Never add an npm, Yarn or Bun lockfile.
- Self-host PostgreSQL and MinIO. Do not replace them with managed third-party services.
- Keep `exceljs` in `serverExternalPackages` in `next.config.ts`. Its `unzipper` 0.12.5 has optional S3 code that needs `@aws-sdk/client-s3`, which is not installed. Bundling it breaks the Properties page.
- Use snake_case for database columns. Prisma maps them to camelCase fields with `@map`.

### Inventory

- Keep quantity-based stock and tracked assets in separate forms. [Inventory settings](../src/frontend/features/inventory/InventorySettings.tsx) uses the same personal form manager as Properties and Rooms. Stock and asset templates are independent. Required fields stay visible.
- Use **Settings → Inventory settings → Field options** to manage storage locations, preferred suppliers, categories, subcategories, units and brands. The stock form also has a **Manage field options** shortcut. Choose a property and field, edit the suggestions and save. For subcategories, choose the parent category first.
- Templates are personal. Field options are shared by inventory managers for the selected property. Changing suggestions leaves existing records, balances and movement history unchanged.
- Store field options in the existing settings table under `inventory-choices:<propertyId>`. The [API](API.md#inventory-movements) requires `inventory:manage` for that property and rejects stale versions. Demo mode uses session storage. See the [handoff](HANDOFF.md#next-steps) for pending database and property isolation checks.
- Asset categories are separate from stock categories and stored as text. Each property edits its own list, and existing assets keep their saved category.
- Tracking modes, conditions and tracking statuses use fixed codes. A property chooses which ones new assets offer, and the first is the default. `LOST` and `DISPOSED` cannot be the default.
- Opening quantity defaults to zero. A positive quantity requires a unit cost. Show or hide the two inputs together. Record opening stock without a purchase expense. See [Inventory movements](API.md#inventory-movements).
- The current implementation transfers the entire balance within one property and returns an entire room usage once at its original cost. Partial movements would require separate design and tests.

### Document numbering

- Each organization counts its own tenant, contract, invoice, payment and receipt numbers in `document_numbers`. Only the organization owner can change the prefix, digits and next number, under **Settings → Document numbering**.
- Issued numbers never change, and the next number only moves forward. A number is unique within one organization, so two organizations can both have `INV-202612-00001`.
- Database triggers number tenants and contracts. The billing and payment code calls `nextNumber()` for the rest. The counter row stays locked until commit, so lock other rows first and take numbers in the order tenant, contract, invoice, payment, receipt.
- A tenant with no property has no number until they join a property or get a first contract.

### Cambodian version

Built on 2026-12-24 and committed in `ee3689a`. The migration `20261224000100_khmer_billing` is applied to local RentalHS. See the [changelog](CHANGELOG.md#unreleased) for the full list.

**Languages**

- English is the fallback language. One globe button switches between English and Khmer, replacing the flags and a two-part EN | ខ្មែរ switch. The choice is saved in `users.locale` and used after sign-in.
- `name` holds the English name and `name_km` the Khmer one, for tenants and properties. Search matches both. Leaving `nameKm` out of a request keeps the saved name. A property's `managerEmail` works the same way; both are in `laterFields` in `property.schema.ts`. Its migration `20261224000200_manager_email` is applied to local RentalHS.
- Each tenant's invoice PDF prints in English, Khmer or both, which is the default. English PDFs also embed Kantumruy Pro, because Inter has no ៛ sign.
- Digits are Western in both languages. English text uses Inter, not Aptos.

**Money**

- Each organization sets its own exchange rate, from a date. An invoice keeps the rate it was issued with. A month not billed yet follows the current rate.
- An invoice has one currency. Riel paid on a dollar invoice is stored in dollars at that invoice's rate, with the riel received beside it. A payment in both currencies makes two payments and two receipts in one transaction. Paying more than the amount due is refused.
- Rent is in the contract currency. Each contract fee, electricity rate and water rate has its own. In Khmer, new ones are typed in riel; the owner chose this on 2026-12-25. Never relabel a saved amount when the language changes. A dollar contract with riel fees cannot be billed without an exchange rate. The migration `20261225000100` is applied to local RentalHS.

**Meter readings**

- Users type the number on the meter, never the usage. A second entry in the same month corrects the first. Readings on an invoice no longer change.
- A meter with no earlier reading needs **This is a new meter**. Replacing a meter adds the old meter's usage to the new one's.
- Recording needs `readings:record`, which owners, managers and staff hold. Staff see no prices.

**HG Residence test scenario:** room 103 must total $103.00, $94.00, $101.00 and $103.25 from November 2026 to February 2027. `hg-residence.test.mjs` checks the totals and `hg-residence-app.test.mjs` checks the screens. Run `pnpm db:sample` to add the building; it is not in local RentalHS.

**Still open**

- Invoices cannot be emailed. Agreement emails use the language picked when sending, not the tenant's.
- The Excel form on the Properties list has no Khmer name (the v4 workbook does), and the billing table and invoice list show property names in English only.
- Five older browser tests fail in `form-excel.spec.ts` (1), `interface.spec.ts` (1) and `properties.spec.ts` (3). They failed before this work and expect earlier versions of those screens.

## Reports

Added on 2026-12-24, not committed. The main page, the shared layout and the three room reports exist; the owner sends each further report as its own step. Reports use real records only, so do not add sample data.

- A money field is in US cents. A column marked `khr` also needs whole riel under the same name plus `Khr`, at the rate saved on that record. The room reports show USD only.
- The status, action, group and overdue choices in the report list are a first draft. Confirm them when building each report.
- Room status follows `roomStatus()`. A reserved room counts in Rooms but not as Occupied, Available or Maintenance, and a note says how many there are. Current rent leaves out contracts that have not started.
- A rent in riel is converted at the newest exchange rate. Without a rate it is left out and a note says so.
- A move-out replaces the contract's end date. The date first agreed comes from audit_logs (`contract.checkout` or `contract.end`). When it was never saved, Details shows a dash.
- The history links a current tenant to the tenant page, and a past tenant to the ledger if the user may open it.
- Demo mode keeps real reports closed, because it has no signed-in user.
- The 403 page uses the experimental `authInterrupts` setting of Next.js. `refuseClosedReport` runs in the dashboard layout, before the page starts streaming.

## Room Assignments

Added on 2026-12-24, not committed. Migrations `20261224000300` and `20261224000400` are applied to local RentalHS. No sample data was added.

- A contract holds the terms; an assignment records who stayed where. Database triggers write the assignment rows, so code changes contracts only.
- A transfer reuses the renewal chain: the new contract points to the old one through `renewed_from_id`. The deposit can still pay old bills.
- The deposit on a transfer is what is held × new rent ÷ old rent.
- Checkout gives no rent back for a month already billed. The owner's example (a $64.00 refund for room 103) needs this.
- The calendar shows the current stay only, from two months before today. Past and booked stays are not drawn. An expired stay runs to today.
- Closed floors are remembered per user in the browser, not on the server.
- `formatDay` keeps its own Khmer month names because some browsers have none.

## Room editing and deletion

Added on 2026-12-24. `updateRoom` and `deleteRoom` in `room.actions.ts` lock the property, then the room. Both use the existing `rooms:create` permission. Deleting sets `archived_at` when the room has any past record, otherwise it removes the row and its meters. No migration was needed.

Uploaded room photos are stored as `/api/v1/rooms/<id>/photos/<name>` in the existing `cover_image_url` and `gallery_images` columns; `room.photos.ts` maps that address to a file in STORAGE_DIR. A save may keep a room's own uploaded addresses but not another room's.

## Performance

Measured on 2026-12-24 with `fast-anything`, Node's profiler and a temporary database: 1,000 rooms, 900 contracts, 9,900 invoices and 21,600 meter readings. Times are median API responses on one PC, without page rendering or network.

| Data for | Before | After |
|---|---|---|
| Room Assignment History | 830 ms | 106 ms |
| Generate Billing | 467 ms | 229 ms |
| Meter Readings | 460 ms | 255 ms |

- Do not port code to Rust for speed. The time goes to PostgreSQL and Prisma, whose engine is already Rust. The app's own calculations take about 25 ms per billing request.
- `loadReadings` fetches only the month's readings and the last one before it. Loading the full history made these pages slower every month.
- Keep `NOT MATERIALIZED` on `scoped` in the history report. Without it PostgreSQL compares every assignment with every other one.
- Every other list and report endpoint measured took about 200 ms or less.

## Unresolved

**snake_case for backend files and JSON payloads.** This was proposed on 2026-12-23, but the code does the opposite. Backend files are named like `contract.repository.ts`, and JSON uses camelCase keys such as `propertyId`. Switching the JSON would change the API, the frontend and the tests together. Follow the existing style until the owner decides.
