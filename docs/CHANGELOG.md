# RHMS change history

[Index](../AGENTS.md#document-index) · Related: [Tasks](TASKS.md) · [Roadmap](ROADMAP.md) · [Goals](GOALS.md) · [Testing](TESTING.md)

## Unreleased

- **Row security:** optional restricted database login (`DATABASE_APP_URL`, role `rhms_app`) makes PostgreSQL enforce row-level security on signed-in requests. Needs migration `20261231000900_row_security_gaps` and `prisma/sql/app-role.sql`. See [Setup](setup.md#restricted-database-login).

- **Cleanup:** the listing module is split into controller, service and repository, inquiry text moved to message files, and an inquiry over 16 KB with a declared length now returns 413.

- **Security:** staff keep collecting rent but can no longer take deposit or move-in money or change prices at registration. Request bodies are capped (64 KB on public and sign-in routes, 16 MB elsewhere) and inquiries are also limited per room.

- **Security:** recording, settling and reversing deposits now also needs `contracts:manage`, so staff can no longer do it. Public inquiries are rate limited and capped at 16 KB.

- **Inquiry alerts:** the top bar bell lists new inquiries for the user's properties, and the Inquiries page can mark one as contacted.

- **Inquiries:** a dashboard page lists listing inquiries with property, room and visitor contacts, limited to the user's own properties.

- **Listing contact:** the Telegram button names the room in a draft message, and inquiries accept the visitor's optional Telegram. Needs migration `20261231000800_inquiry_telegram`.

- **Owner Telegram:** a property can store one optional Telegram username or numeric ID. Listed rooms show it publicly as a Telegram button. Needs migration `20261231000700_owner_telegram`.

- **Property location:** the property form can fill coordinates and the map link from the device location. With `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` set, it also offers a Google map for choosing the spot; opening it loads Google's script in the browser.

- **G13 · Classic Blue** is a new A4 invoice layout in Settings → Invoice Settings, with Khmer-first headings, a numbered item table and three signature lines. Drafts show a zero advance because they have no applied advance yet.

- **G13 · Settings → Invoice Settings** lets billing administrators manage property-specific bilingual templates, logo, bank details and KHQR. Preview blank A4 templates before saving. Monthly and checkout downloads use their current defaults; deposit, utility and custom templates are for printing and download only. No ledger or invoice amounts are changed.

- **G13 · Monthly invoices** now share an A4 preview and download for unbilled calculations and issued invoices. The document shows original currencies, meter usage, applied advances and the remaining balance at the invoice rate. To include a property logo, upload `invoice-logo.png` to that property’s gallery. Bank and KHQR details come from property settings.

- **G23 · Billing** downloads generated invoices from persisted batches and records an important export before releasing the CSV.

### Cambodian version · English and Khmer

- **Meter Readings** lists every rented room with its previous number, a box for the current one, the usage and its cost. It refuses a number below the previous one, handles new and replaced meters, and locks readings that an invoice uses. Staff can enter readings but see no prices.
- **Invoices** has a searchable list and a page per invoice with readings, rates, totals in dollars and riel, and payments. **Record Payment** there takes dollars, riel or both.
- **Settings → Exchange rate** sets the riel rate from a date. Each invoice keeps the rate it was issued with, so old invoices never change.
- Tenants and properties have a Khmer name, and search finds either one. Each tenant's invoices print in English, Khmer or both.
- The globe button in the top bar switches between English and Khmer. The choice is saved per user. English is now the fallback language, and Inter replaces Aptos.
- `pnpm db:sample` also adds HG Residence with six rooms. [One test](../tests/integration/database/hg-residence.test.mjs) checks its four months of totals and [another](../tests/integration/database/hg-residence-app.test.mjs) uses the screens in both languages.
- Needs the [khmer_billing migration](../prisma/migrations/20261224000100_khmer_billing/migration.sql), which only adds columns.
- The Excel form on the Properties list has no Khmer name yet; importing one leaves it empty.

### Reports

- **Reports & Analytics** lists 13 reports in four groups, in English and Khmer. The three room reports are open; the others show "Coming soon". Staff see only the room reports and the Current Tenant List.
- Added the shared report layout: filters kept in the address, summary cards, a chart, a sortable table with totals over every row, an A4 print page and a CSV that Excel opens with Khmer text.
- **Vacant Room List** shows each room ready to rent, how long it has been empty and the rent lost.
- **Room Occupancy Report** shows rooms by status and full and current rent for each property, with a bar for each.
- **Room Assignment History** lists every move-in, move-out and transfer between two dates, with the user who saved it.
- Each change of a room's status is now saved with its time and user. Run `prisma migrate deploy` to add the table.
- Opening a report without permission answers 403, for the page, its data, CSV and print.

### Room Assignments

- **Room Assignments** lists every room by floor with its tenant, people, contract and status. Owners and managers move tenants in, transfer them and move them out from a panel beside the list, which moves below it on phones. Staff can only look. Available in English and Khmer.
- A transfer bills the old room, closes its contract as **Transferred** and opens a linked one with the same end date. The deposit follows the tenant and changes in proportion to the rent.
- **Checkout** on a contract now opens the same one-page Move out form, replacing the six steps. It also takes notes on the room and its next status.
- Checkout no longer gives back rent for unused days when that month is already billed. A last month not billed yet is still charged by the day.
- **Calendar** beside List shows twelve months of stays, one bar per room, with a line for today. Clicking a bar opens the room's details.
- The full history can be filtered by action, tenant or room, and date.
- `pnpm db:sample` now adds HG Residence with nine rooms and two waiting tenants.
- Needs two migrations, [contract_transferred](../prisma/migrations/20261224000300_contract_transferred/migration.sql) and [room_assignments](../prisma/migrations/20261224000400_room_assignments/migration.sql). They add to the database and create one assignment for every existing stay.

### Other changes

- In Khmer, the Edit and Renew contract forms take new fees and utility rates in riel, and the rent in dollars. Riel amounts are saved exactly and converted at the exchange rate on each invoice. Saved dollar amounts stay in dollars until the field is emptied. Needs the [contract_rate_currency migration](../prisma/migrations/20261225000100_contract_rate_currency/migration.sql), which adds two empty columns.
- **Generate Billing**, **Meter Readings** and the **Room Assignment History** report load faster with many rooms, and show the same data. See the [measurements](CONTEXT.md#performance).
- Raised `unzipper`, used by `exceljs`, to 0.12.5 for the fix to [GHSA-2756-j7rr-9464](https://github.com/advisories/GHSA-2756-j7rr-9464). Next.js now loads `exceljs` outside its server bundle, because this version of `unzipper` broke the Properties page with "Can't resolve '@aws-sdk/client-s3'". Two advisories under `minio` have no compatible fix yet; see [Constraints](CONSTRAINTS.md#known-gaps).
- Removed code that nothing used: seven small starter files, the old Excel sheet builder and two unused exports. Nothing changes on screen.
- Room photos can be uploaded in the Add and Edit room forms, as well as linked. The browser makes large photos smaller first. They are private: only people who may read the room can open them.
- The users database test no longer sends email through the SMTP server in `.env`.
- Added **Edit** and **Delete** to each room on the Rooms page, for owners and managers. A room with an active or upcoming contract, or with equipment in it, cannot be deleted. A room with past records is hidden and its history stays; an unused one is removed. See the [API](API.md) and [workflow](WORKFLOW.md#edit-or-delete-a-room).
- Added **Manager email** to properties: the Add and Edit forms, Property settings, the property page and both Excel workbooks. Owner email now sits beside the owner's name and phone. Older workbooks still import. Needs the [manager_email migration](../prisma/migrations/20261224000200_manager_email/migration.sql), which adds one empty column.
- The [v4 property workbook](templates/RHMS-Property-v4.xlsx) was regenerated and now also has the Khmer name.
- Removed Excel import and export from the Edit property form. The Properties list keeps both.
- Refreshed the shared look: a darker sidebar with closer rows, outlined status pills and small table headers on every page. The Property page lines up its two cards. Anywhere on a row in the Properties list opens the property.
- Forgot password now emails its link through the SMTP settings. Before, it sent nothing unless a separate recovery service was configured.
- The forgot password, reset password, set password and confirm email pages now use the sign-in page's layout, pictures and colors.
- Super Admins now see every account in Administration > Users, with a Business column and filter and a "No role" label for sign-ups without a business. They can edit or deactivate accounts outside their own business, but cannot change their role. Owners still see only their own business.
- **Settings → Document numbering** lets the business owner set the prefix, digits and next number for tenants, contracts, invoices, payments and receipts. Each organization now counts its own numbers. Issued numbers never change.
- Tenant (TN) and contract (RC) codes are now saved running numbers, such as TN-2026-0001, instead of part of the record ID. Existing records are numbered in the order they were added, so their codes change.
- Tenant cards and details link to the account ledger for users who may view invoices.

- Field Options lets each property choose the default and visible tracking modes, conditions and tracking statuses for new assets.

- Field Options now manages asset categories separately from stock categories. Existing assets keep their saved category.

- Inventory settings now supports property-specific field options for storage locations, suppliers, categories, subcategories, units and brands. Changes only affect suggestions.

- Settings now supports personal stock and asset forms using the same controls as property and room forms.

- Inventory now assigns stock codes, supports opening balances without expenses, records storage transfers and room returns, and accepts stock and asset images.

### Accounts · Sign-up and becoming an owner

- **Sign Up** at `/register` takes a name, email and phone, then emails a link to set the password. It needs SMTP; without it the page says so. A new account has no role and sees only its personal home page.
- **Become a property owner** on that page opens the account's own organization, now or later. Its owner can then add a first property. The same account can still rent.
- Not included: listing homes publicly and booking them online. See the [API](API.md#sign-up) and [Security](SECURITY.md#sign-up).

### Brand · Juol/ជួល

- The system was renamed from Summit Rentals to **Juol/ជួល** in the sidebar, sign-in pages, emails, public homepage, browser title and API docs. The public homepage now shows a "Juol / ជួល" wordmark.
- The system is named **Juol/ជួល** and uses its own logo in the sidebar, on the sign-in and sign-up pages and as the browser icon. Account emails use the new name. An uploaded login logo still replaces it on those pages.
- Excel files keep their RHMS names, so existing templates still import.

### Storage · MinIO and separate slides

- Login page pictures are stored in MinIO, with a new `files` table. Uploads stay private; publishing makes a public copy and unpublishing removes it. Other files remain in STORAGE_DIR. See [Setup](setup.md#files-and-email) and [Security](SECURITY.md#object-storage).
- Each slide has **Show on**: Sign in, Sign up or both. The editor previews either page.
- A migration now creates the asset tables, so `prisma migrate deploy` works on an empty database. Databases that already have them are unchanged.

### G25 · Login page and its settings

- The sign-in page has a new two-column design with a slideshow, Google and Apple buttons, a show-password button and **Remember me** (30 days; otherwise 8 hours). GitHub sign-in appears when it is configured.
- **Settings → Login Page Customization** edits slides, timing, logo, colors and texts in English and Khmer, with a live desktop and mobile preview. Saving publishes at once, without a rebuild. Only a Super Admin or the installation's owner can use it. See the [API](API.md#login-page), [Security](SECURITY.md#login-page) and [Setup](setup.md#google-and-apple-sign-in).
- Google and Apple sign-in need credentials and have not been tried against the real providers. No migration: the settings are one row in `settings`.

### G07 · Property form templates

- Owners can create, edit, enable, disable and delete personal templates in Settings. The property editor and record dialogs offer enabled templates and preserve required fields. See the [API](API.md#property-form-templates) and [workflow](WORKFLOW.md#property-settings).

### Administration · Users List

- Administration > Users lists the organization's users from the database. It has search, role, status and last-login filters kept in the URL, sorting, server-side pages of 10, 25 or 50, and empty states. Phones show cards, and tablets hide Login IP.
- Add New Admin sends a 48-hour invitation, and the user sets their own password. Without SMTP the link is shown once to copy. Edit, view details with recent activity, resend the invitation, send a reset link, and deactivate or activate with confirmation. There is no permanent delete.
- The server enforces self-protection, Super Admin and last-Super-Admin rules, rate limits and activity logging. Sign-in now records the time and client IP. Express trusts forwarded addresses only from the local proxy (TRUST_PROXY). See [API](API.md#user-administration), [Security](SECURITY.md#user-administration) and [Setup](setup.md#client-address).

### Platform · Organizations, step 1

- Added organizations and organization members as the account boundary above properties. Existing owners each get one organization that holds their properties and staff. New properties join the creator's organization. See [Database](DATABASE.md#organizations).
- Next: per-organization settings, per-organization document numbering, then organization-level RLS.

### G04 · Inventory stock and assets

- Inventory now has **Stock** and **Assets** tabs (`?tab=assets`). The header button adds an item or an asset to match the tab.
- Room pages list the equipment recorded in that room, with a link to manage it in Inventory.

### Security · Row-level security, phase 1

- Added PostgreSQL policies that scope property, room, tenant, contract, invoice, deposit and payment rows to the user in `rhms.user_id`. The table owner, which the application still uses, is unaffected. See [Database](DATABASE.md#row-level-security) and the [isolation test](../tests/integration/database/row-level-security.test.mjs).

### G08 · Room settings

- Added **Settings → Room settings** with personal room form templates that match property forms. **Use form** opens a full-page Add room editor, like Property settings, without the hidden optional fields. See the [API](API.md#property-form-templates) and [workflow](WORKFLOW.md#room-settings).
- Removed Excel import and export from the Add room form.

### Setup · Backend port

- Express now listens on `127.0.0.1:5000` by default, and the Next.js rewrite and server-side API calls point there. Set `API_PORT` and `API_URL` to override. See [Setup](setup.md#server-configuration-and-deployment).

### G07 · Property settings

- Added the [two-panel bilingual form](../src/frontend/features/properties/components/PropertySettingsForm.tsx), status filters and [workbook endpoints](API.md#property-settings). The [template](templates/RHMS-Property-v4.xlsx) follows the supplied field list. Comparison with the original workbook remains pending.
- Added [soft deletion](../prisma/migrations/20261222000100_property_settings/migration.sql) and protected archived records against edits. Dated rates and invoice snapshots remain in place.
- Added [mapping tests](../tests/unit/property-settings.test.ts), [browser checks](../tests/e2e/properties.spec.ts) and [authenticated import checks](../tests/integration/database/properties-app.test.mjs).

### G04 · Dashboard navigation

- Sidebar screens now share one Next.js route. Dashboard, record and session reads go through the [Express API](API.md#dashboard-reads). Local development reuses recently visited pages for five seconds.
- Rooms and Tenants fetch independent data in parallel. The unassigned tenant list reads only the four columns used for display. Vitest writes transformed modules under `.next/cache/vitest` to reduce file changes in `node_modules` during local development.
- Sidebar links indicate pending navigation. Dashboard pages without a dedicated loading view share a skeleton.
- Properties list and export queries share the authorization and renewal check within a single Express request. Tailwind scans the application source tree.

### G07 and G08 · Excel forms

Property and room forms now support [Excel import and export](WORKFLOW.md#property-and-room-excel-forms). A shared template has one sheet per form. Imports run in the browser and require review and Save. Property billing fields follow the form's existing permissions.

### G07 · Full property profile

2026-12-21

- The [property form](../src/frontend/features/properties/components/PropertyForm.tsx) covers the [property specification](../properties_module_full_specification.md): full address and map, owner and manager contacts, rates, standard fees, due day, late fee, payment instructions, amenities and house rules. The [property page](../src/frontend/features/properties/PropertyPage.tsx) shows them.
- [Monthly fees](../src/backend/modules/billing/billing.fees.ts) follow contract, then room, then property, then none. Water can be charged by meter, person or room. A changed rate starts the same day and never alters an existing invoice.
- Contracts record parked motorbikes and cars and a trash fee. An empty contract fee now uses the property's fee; 0 means no fee.
- A property can have its own late fee, charged once per invoice. Otherwise the rule in settings applies.
- Photos, floor plans, legal documents and a payment QR code are private files. Invoice PDFs print the payment details, and agreements print the house rules.
- A missing property or room page no longer hangs while it streams.
- [One migration](../prisma/migrations/20261221000700_property_profile/migration.sql) maps the earlier property types and adds the columns. Existing properties keep empty fields until they are edited.

### G08 · Room profiles

2026-12-21

The [Rooms page](../src/frontend/features/rooms/RoomList.tsx) links to room details and separates reserved rooms from vacancies. The bilingual [room form](../src/frontend/features/rooms/RoomForm.tsx) suggests deposits and accepts physical details, opening readings, utility and fee overrides, and photo links. [Migration 00800](../prisma/migrations/20261221000800_room_profile/migration.sql) scopes meter serials to each property and preserves existing rooms.

### G07 · Property details

2026-12-21

- Added the [Properties list](../src/frontend/features/properties/PropertiesPage.tsx), the [Property Details page](../src/frontend/features/properties/PropertyPage.tsx) and a small [room page](../src/frontend/features/rooms/RoomPage.tsx) with a maintenance switch, in Khmer and English.
- [One rule](../src/shared/utils/room.ts) now decides a room's status everywhere: Occupied, Available or Maintenance. A contract past its end date stays Occupied until checkout. A tenant who moves in later shows the room as Available with the date.
- Archiving is refused while a room has an active or upcoming contract. An archived property leaves lists and room selection and takes no new contracts. Its records stay, and it can be restored.
- New rooms go to a chosen property and floor with a type, limit, exact rate, currency and meter numbers. A room number is unique in its property. Before, every room went to floor 1 of the default property.
- New permissions: properties:read for everyone, properties:update for owners and managers, properties:manage for owners. Staff see no totals or contract rent.
- [One migration](../prisma/migrations/20261221000600_property_details/migration.sql) adds the columns, numbers existing properties from PROP-001 and adds four room types. It stops without changes if a property already uses a room number twice.
- `pnpm db:sample` adds an example property with 9 rooms. The normal seed never does.

### Tenant profile form

2026-12-21

- The [Add tenant form](../src/frontend/features/tenants/components/TenantRegistrationForm.tsx) has a new layout with photo, gender, date of birth and emergency contact, and a review step before saving. Choosing a room opens the contract, meter and money parts. Phone is now required.
- A tenant can be saved without a room. They are listed on the Tenants page, where a room can be assigned later.
- Edit tenant uses the same card. The date of birth moved from the contract occupant to the tenant.
- [One migration](../prisma/migrations/20261221000500_tenant_profiles/migration.sql) adds the columns, and copies existing birth dates and properties. Photos are kept in STORAGE_DIR.

### Tenant editing

2026-12-21

- [Edit tenant](../src/frontend/features/tenants/components/TenantEditForm.tsx) now covers name, phone, email, birth date and ID number, laid out like the create form. Staff can edit the first three. The details page shows phone and email.
- Edits are logged without the personal values, and an edit based on old data is refused. No migration.

### G10 · Contract details

2026-12-21

- Added the [contracts list](../src/frontend/features/contracts/ContractsPage.tsx) and the [Contract Details page](../src/frontend/features/contracts/ContractPage.tsx): terms, occupants, signed copies, deposit settlement, print, email, new invoice, renewal and a six-step [checkout](../src/frontend/features/contracts/CheckoutPage.tsx), in Khmer and English.
- Added the [contracts module](../src/backend/modules/contracts) and its `/api/v1/contracts` operations, documented in Swagger. A checkout bills, settles, closes stays and frees the room in one transaction. It saves only the amounts that were confirmed.
- New permissions: contracts:read and contracts:manage for owners and managers, identity:read for owners. Staff cannot open contracts.
- Billing now uses a contract's own electricity and water rates, a fixed water fee instead of the meter, and a payment due day. A month shared by a contract and its renewal is charged by the day on both.
- Two migrations. [One](../prisma/migrations/20261221000300_contract_scheduled/migration.sql) adds an enum value. [The other](../prisma/migrations/20261221000400_contract_details/migration.sql) adds the contract columns and the contract_occupants, contract_documents and email_logs tables, and lists each current tenant as an occupant. PostgreSQL cannot remove enum values, so roll back by restoring the previous build and leaving the new columns in place.
- Added nodemailer for the agreement email. It stays off until SMTP_HOST and SMTP_FROM are set. Signed copies are kept in STORAGE_DIR.

### G11 · Security deposits

2026-12-21

- Added the [Security Deposits page](../src/frontend/features/deposits/DepositsPage.tsx) with totals, URL filters, a paged table, and forms to record, apply, refund, forfeit, void and reverse, in Khmer and English.
- Added the [deposits module](../src/backend/modules/deposits) and nine `/api/v1/deposits` operations, documented in Swagger. Each settlement locks the deposit and invoice, and commits with its ledger entries and audit event. Owners and managers can use it. Staff cannot.
- Two migrations. [One](../prisma/migrations/20261221000100_deposit_types/migration.sql) adds enum values. [The other](../prisma/migrations/20261221000200_security_deposits/migration.sql) adds deposit details and the append-only deposit_transactions table, and turns deposits marked returned into full refunds. PostgreSQL cannot remove enum values, so roll back by restoring the previous build and leaving the new columns in place.
- A deposit applied to a bill pays the invoice but is left out of Collected on the billing page.
- Fixed: cancelled payments no longer count toward an invoice in the ledger. Deposit reversals have their own ledger label. The tenant form now saves how a deposit was paid and who recorded it.

### Tenant registration

2026-12-21

- The [Add tenant page](../src/frontend/features/tenants/components/TenantRegistrationForm.tsx) now records the tenant, contract, opening meter readings, monthly charges, security deposit and advance payment, in Khmer and English. A summary shows the monthly total, the money received and the opening ledger balance. The dashboard's Add Tenant button opens it.
- Added [POST /tenants/register](../src/backend/modules/tenants/registration.repository.ts). Everything saves in one transaction or not at all, and a retry returns the first result. Staff without payments:record can register at the room price only.
- A reading dated on the lease start day is now the opening value for billing, not usage.
- No migration. Verified by the [database test](../tests/integration/database/tenant-registration.test.mjs), which follows a move-in to its first invoice and ledger balance, and by the [browser test](../tests/e2e/tenant-registration.spec.ts). The database suites ran on a temporary PostgreSQL 19 server because Docker was not running.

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
