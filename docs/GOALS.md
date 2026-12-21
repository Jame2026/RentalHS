# RHMS project goals

[Index](../AGENTS.md#document-index) · Related: [Project](PROJECT.md) · [Roadmap](ROADMAP.md) · [Tasks](TASKS.md) · [Testing](TESTING.md)

The first release covers phases 01–12. Priority reflects business importance. Test each goal against the matching ID in [TESTING.md](TESTING.md).

| ID | Goal | Outcome | Priority | Phase |
|---|---|---|---|---|
| G01 | Project foundation | Create the strict TypeScript app, configure pnpm, linting, CI, Prisma and PostgreSQL. | Critical | 01 |
| G02 | Authentication | Implement Auth.js sign-in, sign-out, recovery and account disabling. | Critical | 02 |
| G03 | Authorization | Map roles to properties and enforce permissions in services. | Critical | 02 |
| G04 | Interface | Build the responsive daisyUI shell, themes, navigation and form controls. | Critical | 03 |
| G05 | Localization | Wire next-intl, font loading, date, numeral and currency formatting. | Critical | 03 |
| G06 | Dashboard | Aggregate occupancy, receipts, unpaid balances, costs and expiring leases. | High | 10 |
| G07 | Properties | Create buildings and floors, assign owners and support archiving. | High | 04 |
| G08 | Rooms | Add room types, rates, deposits, amenities, photos and availability filters. | High | 04 |
| G09 | Tenants | Store contacts, occupants, private documents and rental history. | High | 05 |
| G10 | Contracts | Implement signing, check-in, renewal, termination and printable agreements. | High | 06 |
| G11 | Deposits | Record collections, authorized deductions and refunds in a separate ledger. | High | 06 |
| G12 | Utilities | Capture dated meter readings, photos, replacements and effective rates. | High | 07 |
| G13 | Invoices | Generate monthly drafts, itemize charges and adjustments, issue and print bills. | High | 08 |
| G14 | Payments | Record cash and transfer payments, allocations, evidence, refunds and reversals. | High | 09 |
| G15 | Receipts | Number each confirmed payment and produce bilingual printable receipts. | High | 09 |
| G16 | Expenses | Track categorized property expenses and attachments. | High | 10 |
| G17 | Financial reports | Export PDF and Excel reports for collections, expenses, arrears, occupancy and usage. | High | 10 |
| G18 | Maintenance | Assign repairs, attach photos, track progress and link costs. | Medium | 13 |
| G19 | Notifications | Schedule due, overdue, expiration and confirmation notices with delivery history. | Medium | 14 |
| G20 | KHQR payments | Create payment references and verify transactions with the provider. | Medium | 14 |
| G21 | Telegram | Link consenting recipients and send localized reminders and invoice links. | Medium | 14 |
| G22 | Tenant portal | Expose personal contracts, invoices, receipts, usage and repair requests. | Medium | 15 |
| G23 | Audit history | Record actor, property, action, target, time and outcome for sensitive changes. | High | 11 |
| G24 | Backup and restore | Schedule daily database and private file backups and document recovery. | Critical | 11 |
| G25 | Settings | Manage branding, numbering, rates, exchange rates and document preferences. | High | 11 |
| G26 | Testing and security | Automate business, access, rendering and performance checks in CI. | Critical | 12 |
| G27 | Deployment | Prepare staging, monitoring, migrations, production release and rollback. | Critical | 12 |
