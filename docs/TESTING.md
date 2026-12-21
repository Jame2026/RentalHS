# RHMS acceptance tests

[Index](../AGENTS.md#document-index) · Related: [Goals](GOALS.md) · [Tasks](TASKS.md) · [Rules](RULES.md) · [Setup](setup.md) · [G01 evidence](g01-verification.md) · [G02 evidence](g02-verification.md) · [G03 evidence](g03-verification.md) · [G04 evidence](g04-verification.md)

Use Vitest for calculations and policy checks, isolated PostgreSQL for migrations and concurrent writes, and Playwright for browser journeys and PDF generation. Use synthetic records for two owners, two properties and two tenants. Freeze the clock at a Phnom Penh month boundary. Stub messaging and payment providers.

## Running the foundation checks

Follow [local setup](setup.md) to install dependencies and Chromium. Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and `pnpm test:all` in a fresh checkout. The database suite migrates an empty PostgreSQL database, checks migration status, seeds it and verifies its contents. A separate populated database exercises the original Rental upgrade and repeat seeding.

Vitest discovers `tests/unit/**/*.test.ts` and colocated `src/backend/modules/**/*.test.ts`. The Node test runner owns the Docker database suite. Playwright owns the API, authentication and browser specs. The foundation checks do not certify later business goals.

## Reference billing case

Use a KHR contract with rent of 400,000៛. Electricity moves from 1,200 to 1,350 at 1,000៛ per kWh. Water moves from 100 to 112 at 2,000៛ per m³. Expect 150,000៛ electricity, 24,000៛ water and 574,000៛ total. Pay 200,000៛ twice with the same request key. Expect one receipt and 374,000៛ due. Pay that balance with a new key and expect two receipts and zero due. Reverse the second payment and expect 374,000៛ due again.

## Acceptance matrix

| Goal | Scenario | Expected behavior |
|---|---|---|
| G01 | Project foundation | Build from a clean checkout and migrate an empty test database. |
| G02 | Authentication | Reuse a reset link and try a disabled account’s existing session. Both fail. |
| G03 | Authorization | Manager A cannot read, change or export a tenant from property B. |
| G04 | Interface | Complete a form by keyboard at 360 px and desktop width without clipped controls. |
| G05 | Localization | Switch km to en on a tenant detail page. Keep the same record and preserve Khmer names. |
| G06 | Dashboard | Compare each card with its filtered detail list for one property and month. |
| G07 | Properties | An archived property retains history and rejects new leases. |
| G08 | Rooms | Reserve a room and confirm it leaves the available list. |
| G09 | Tenants | Save សុខ ដារ៉ា and search by ដារ៉ា. Verify the phone retains its leading zero. |
| G10 | Contracts | Submit two overlapping bookings concurrently. Only one commits. |
| G11 | Deposits | Collect 100 USD, deduct 15 and refund 85. Balance is zero and rent is unchanged. |
| G12 | Utilities | Compute 150 kWh and 12 m³ from the reference readings. Reject an unexplained decrease. |
| G13 | Invoices | Run the same billing period twice. Exactly one regular invoice exists per contract. |
| G14 | Payments | Apply a partial payment and retry the request. The outstanding amount changes once. |
| G15 | Receipts | Two installments produce two receipts. Reprints keep the same numbers. |
| G16 | Expenses | Enter one repair expense and confirm it appears once in its property’s expense report. |
| G17 | Financial reports | Reconcile report totals with source entries by currency, excluding deposits from rent. |
| G18 | Maintenance | Close a repair with one linked expense. Reopening it creates no duplicate expense. |
| G19 | Notifications | Settle a bill before dispatch. The queued overdue notice is suppressed. |
| G20 | KHQR payments | An unverified scan posts nothing. Repeated verified events credit once. |
| G21 | Telegram | Unlink the recipient before dispatch. No message is sent. |
| G22 | Tenant portal | Tenant A cannot retrieve tenant B’s receipt by changing its identifier. |
| G23 | Audit history | Trace a reversal to the original payment without exposing identification data. |
| G24 | Backup and restore | Restore to isolation and reconcile balances and attachment counts. |
| G25 | Settings | Change the default tariff and confirm an issued invoice reprints unchanged. |
| G26 | Testing and security | Pass the MVP release checks and record test evidence for the candidate build. |
| G27 | Deployment | Rehearse release and rollback on staging and verify the previous build still reads its data. |

## Release checks

- Pass every applicable goal and approved financial fixture. Require zero duplicate regular invoices, successful unauthorized reads or writes, and known critical defects.
- Run the full check-in through check-out workflow in both languages. Compare translation keys and review every core screen at phone, tablet and desktop widths. Inspect printed Khmer marks and stacked consonants at actual size.
- Proposed performance test for the two-second target uses 20 warm navigations per core page on staging with 1,000 rooms and a recorded network profile. Require p95 time to usable content below two seconds once the profile is agreed.
- Record build, fixture version, test command, expected and actual results, reviewer and redacted evidence. Mark unexecuted tests as pending.
