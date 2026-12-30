# RHMS implementation checklist

[Index](../AGENTS.md#document-index) · Related: [Goals](GOALS.md) · [Roadmap](ROADMAP.md) · [Testing](TESTING.md) · [Workflow](WORKFLOW.md) · [Changelog](CHANGELOG.md) · [Prompt](PROMPT.md)

All tasks start pending. Use [TESTING.md](TESTING.md) for acceptance. Mark a task complete only after recording the change reference and test result beside it.

## 01 · Foundation

- [x] **G01 · Project foundation** — [Foundation tooling and CI](CHANGELOG.md#g01--foundation-tooling) verified on 2026-12-18.
  - [x] [G01 acceptance evidence](g01-verification.md) — Clean checkout built, both migrations applied to empty PostgreSQL, 34 tests passed.

## 02 · Identity and property access

- [x] **G02 · Authentication** — [Auth.js sign-in, sign-out, recovery and account disabling](CHANGELOG.md#g02--authentication) verified on 2026-12-18.
  - [x] [G02 acceptance evidence](g02-verification.md) — Reset replay returned 400. A disabled session received 401.
- [x] **G03 · Authorization** — [Property memberships and scoped permissions](CHANGELOG.md#g03--authorization) verified on 2026-12-19.
  - [x] [G03 acceptance evidence](g03-verification.md) — Manager A was denied read, change and export of a property B tenant.

## 03 · Bilingual interface

- [x] **G04 · Interface** — Responsive daisyUI shell, themes, navigation and form controls, verified on 2026-12-24 (`ee3689a`).
  - [x] [G04 acceptance evidence](g04-verification.md) — Payment form completed by keyboard at 360 px and 1440 px in both languages without clipped controls.
  - [x] Rerun the full PostgreSQL suite with Docker. Every database suite passed in Docker on 2026-12-24, on the code committed in `ee3689a`.
- [ ] **G05 · Localization** — Wire next-intl, font loading, date, numeral and currency formatting.
  - [x] [Every page is translated](../tests/e2e/languages.spec.ts): 28 pages checked in each language on 2026-12-24.
  - [ ] Run the G05 acceptance check and attach evidence.

## 04 · Property inventory

- [ ] **G07 · Properties** — Create buildings and floors, assign owners and support archiving.
  - [x] G07 acceptance check — an archived property kept its contracts and refused new ones, also when both happened at once. See the [property](../tests/integration/database/properties.test.mjs) and [app](../tests/integration/database/properties-app.test.mjs) suites, run on a temporary PostgreSQL 19 server.
  - [x] Property specification: address, contacts, rates, fees, late fee, payment details, rules and files.
  - [x] Rerun the PostgreSQL suites in Docker. Passed on 2026-12-24.
  - [x] Verify property settings, workbook upserts, soft deletion and unchanged invoice snapshots on isolated PostgreSQL 19. See [G07 settings](CHANGELOG.md#g07--property-settings).
  - [ ] Compare the generated v4 template with the original workbook when available.
  - [ ] Assign other owners and staff to a property from the app.
- [ ] **G08 · Rooms** — Add room types, rates, deposits, amenities, photos and availability filters.
  - [x] [Room creation and filtering](../tests/e2e/rooms.spec.ts) verified on English desktop and Khmer mobile. [Property tests](../tests/integration/database/properties.test.mjs) cover reserved move-ins, property-scoped serials and opening readings.
  - [ ] Verify the separate paid booking and cancellation workflow.

## 05 · Tenant records

- [ ] **G09 · Tenants** — Store contacts, occupants, private documents and rental history.
  - [ ] Run the G09 acceptance check and attach evidence.

## 06 · Leases and deposits

- [ ] **G10 · Contracts** — Implement signing, check-in, renewal, termination and printable agreements.
  - [x] G10 acceptance check — two renewals raced for one room and one committed; a renewal over another booking was refused. See the [contract](../tests/integration/database/contracts.test.mjs) and [app](../tests/integration/database/contracts-app.test.mjs) suites, run on a temporary PostgreSQL 19 server.
  - [x] Rerun the PostgreSQL suites in Docker. Passed on 2026-12-24.
  - [ ] Have the default agreement terms checked against local law.
- [ ] **G11 · Deposits** — Record collections, authorized deductions and refunds in a separate ledger.
  - [x] [G11 acceptance check](../tests/integration/database/deposits.test.mjs) — Collected 100 USD, forfeited 15 and refunded 85. Balance is zero and rent is unchanged. Run on a temporary PostgreSQL 19 server.
  - [x] Rerun the PostgreSQL suite in Docker. Passed on 2026-12-24.

## 07 · Meter readings

- [ ] **G12 · Utilities** — Capture dated meter readings, photos, replacements and effective rates.
  - [x] Meter Readings page, new and replaced meters, and refusal of lower numbers. See the [scenario](../tests/integration/database/hg-residence.test.mjs) and [screen](../tests/integration/database/hg-residence-app.test.mjs) tests, passed on 2026-12-24.
  - [ ] Add reading photos.
  - [ ] Run the G12 acceptance check and attach evidence.

## 08 · Monthly billing

- [ ] **G13 · Invoices** — Generate monthly drafts, itemize charges and adjustments, issue and print bills.
  - [x] Property-scoped Invoice Settings, sample previews and default monthly/checkout PDF layouts. See [template checks](../tests/unit/invoice-settings.test.ts).
  - [ ] Verify template saving, reload and access denial using isolated PostgreSQL and the full settings UI.
  - [ ] Run the G13 acceptance check and attach evidence. Generation, duplicate prevention and penalties pass in [the database suite](../tests/integration/database/billing.test.mjs); adjustments, the issue step and notification delivery remain.
  - [x] Invoice list, invoice page and PDF in English, Khmer or both. [Tested](../tests/integration/database/hg-residence-app.test.mjs) on 2026-12-24.

## 09 · Collections and receipts

- [ ] **G14 · Payments** — Record cash and transfer payments, allocations, evidence, refunds and reversals.
  - [x] Pay an invoice in dollars, riel or both. [$50 and 212,000 riel settle $103](../tests/integration/database/hg-residence.test.mjs), and a repeated request counts once. Passed on 2026-12-24.
  - [ ] Run the G14 acceptance check and attach evidence.
- [ ] **G15 · Receipts** — Number each confirmed payment and produce bilingual printable receipts.
  - [ ] Run the G15 acceptance check and attach evidence.

## 10 · Dashboard and reporting

- [ ] **G06 · Dashboard** — Aggregate occupancy, receipts, unpaid balances, costs and expiring leases.
  - [ ] Run the G06 acceptance check and attach evidence.
- [ ] **G16 · Expenses** — Track categorized property expenses and attachments.
  - [ ] Run the G16 acceptance check and attach evidence.
- [ ] **G17 · Financial reports** — Export PDF and Excel reports for collections, expenses, arrears, occupancy and usage.
  - [ ] Run the G17 acceptance check and attach evidence.

## 11 · Administration and recovery

- [ ] **G23 · Audit history** — Record actor, property, action, target, time and outcome for sensitive changes.
  - [ ] Run the G23 acceptance check and attach evidence.
- [ ] **G24 · Backup and restore** — Schedule daily database and private file backups and document recovery.
  - [ ] Run the G24 acceptance check and attach evidence.
- [ ] **G25 · Settings** — Manage branding, numbering, rates, exchange rates and document preferences.
  - [x] Personal inventory forms (`c4d4bed`) — [Browser test](../tests/e2e/inventory-settings.spec.ts) passed on 2026-12-23 for stock form creation, separate asset fields and Khmer mobile layout.
  - [x] Exchange rate page. [A later rate leaves issued invoices unchanged](../tests/integration/database/hg-residence.test.mjs). Passed on 2026-12-24.
  - [ ] Run the G25 acceptance check and attach evidence.

## 12 · MVP release

- [ ] **G26 · Testing and security** — Automate business, access, rendering and performance checks in CI.
  - [ ] Run the G26 acceptance check and attach evidence.
- [ ] **G27 · Deployment** — Prepare staging, monitoring, migrations, production release and rollback.
  - [ ] Run the G27 acceptance check and attach evidence.

## 13 · Repairs

- [ ] **G18 · Maintenance** — Assign repairs, attach photos, track progress and link costs.
  - [ ] Run the G18 acceptance check and attach evidence.

## 14 · Messaging and KHQR

- [ ] **G19 · Notifications** — Schedule due, overdue, expiration and confirmation notices with delivery history.
  - [ ] Run the G19 acceptance check and attach evidence.
- [ ] **G20 · KHQR payments** — Create payment references and verify transactions with the provider.
  - [ ] Run the G20 acceptance check and attach evidence.
- [ ] **G21 · Telegram** — Link consenting recipients and send localized reminders and invoice links.
  - [ ] Run the G21 acceptance check and attach evidence.

## 15 · Tenant self-service

- [ ] **G22 · Tenant portal** — Expose personal contracts, invoices, receipts, usage and repair requests.
  - [ ] Run the G22 acceptance check and attach evidence.
