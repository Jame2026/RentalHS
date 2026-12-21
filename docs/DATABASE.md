# RHMS PostgreSQL and Prisma design

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [API](API.md) · [Security](SECURITY.md) · [Rules](RULES.md) · [Setup](setup.md)

## Core records

Use UUID primary keys, explicit foreign keys and UTC creation timestamps. Each property-scoped table carries property_id. Use composite references such as (property_id, room_id) to prevent cross-property links. Add a matching unique key on each referenced parent.

| Records | Key fields and relationships |
|---|---|
| users, accounts, sessions, verification_tokens | Auth.js identities, session expiry and disabled_at |
| roles, permissions, role_permissions, memberships | One role per (user_id, property_id). Platform roles such as super_admin stay in user_roles |
| properties, floors, room_types, rooms | Floor belongs to property. Room code unique within property |
| tenants, tenant_documents | Full name, phone text, optional portal user, private object key |
| contracts, contract_tenants | Room, start, exclusive end, monthly rent, currency, due day, status and occupants |
| contract_fees, tenant_charges | Recurring monthly fees per contract, and one-off charges or discounts per period. Only approved charges bill; a billed charge links to its invoice |
| deposit_entries | Contract, collection or deduction or refund, amount, reason and actor |
| meters, meter_readings, utility_rates | Room, utility, installed_on and removed_on, nonnegative decimal readings and effective tariff. A replacement meter is a new row |
| invoices, invoice_items | Contract, period (first of month, null for adjustments), number from invoice_number_seq, issue and due dates, total_minor, applied exchange rate and date, snapshot. Items carry kind, amount_minor in the invoice currency and a source_key unique per invoice |
| payments, payment_allocations, receipts | Payment reference, invoice, applied amount and unique receipt per payment |
| reversals | Original payment, affected allocations, amount, reason and timestamp |
| expenses, expense_categories | Property, category, paid date, amount and optional evidence |
| settings, exchange_rates, audit_logs | Property defaults, dated rate source and immutable event metadata |
| maintenance_requests, notifications, outbox | Later repair work, recipient preferences and deduplicated delivery events |

## Integrity checks

- Use local DATE values for occupancy and billing periods. Exclude overlapping committed room intervals with a PostgreSQL range exclusion constraint in a reviewed migration. Adjacent stays may share a boundary.
- A unique index on (contract_id, period) allows one regular invoice per contract and month; adjustments leave period null. Preserve the original and issue linked adjustments for corrections.
- Lock affected invoices in stable order when allocating. Reject nonpositive amounts, overpayments and currency mismatches. Constrain provider transaction references and scoped request keys to be unique.
- Store money in BIGINT minor units and serialize as strings. Use NUMERIC for quantities and rates. Proposed rounding is half-up per line to the invoice currency’s minor unit.
- Index invoices by property, due date and status. Index readings by meter and time. Test migrations on seeded data, including an archived property.

## Balances

Invoice due equals issued charges plus signed adjustments minus applied payments plus reversed allocations. Deposit held equals collections minus deductions and refunds. Reconcile currencies separately. Preserve the original exchange rate, source and timestamp on converted lines.
