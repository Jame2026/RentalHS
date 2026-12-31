# RHMS PostgreSQL and Prisma design

The [asset category migration](../prisma/migrations/20261223000300_asset_categories/migration.sql) preserves existing category codes as text in `asset_items.category`. Each property can override the defaults through `assetCategories` in its `inventory-choices:<propertyId>` setting. Editing options never rewrites asset records.

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [API](API.md) · [Security](SECURITY.md) · [Rules](RULES.md) · [Setup](setup.md)

## Core records

Invoice Settings use `Setting.key = invoice-settings:<propertyId>` and a versioned [template catalog](../src/shared/schemas/invoice-settings.ts). Treat the JSON as private: it includes bank details and embedded PNG/JPEG images. Only `billing:configure` can manage it. Reprints use the current purpose default, including payment instructions; invoice items, amounts and exchange rates are not rewritten. With no catalog or no template for a purpose, the standard layout and property payment details apply. Invalid stored catalogs fail closed with 409: preserve the row, have an authorized administrator restore its last validated version from backup, and verify the payee before reprinting. Do not delete the row to clear an error.

Property settings use the existing PropertyType, PropertyStatus, Currency and RateBasis enums. The nested billing fields map to Decimal columns and dated UtilityRate rows. The amenities boolean map stores the selected keys in the existing string array. The [settings migration](../prisma/migrations/20261222000100_property_settings/migration.sql) defaults new records to Cambodia and one deposit month without rewriting existing values. Deleting an archived property records `deleted_at`, revokes its memberships and keeps its code, floors, files, rates and audit history.

Use UUID primary keys, explicit foreign keys and UTC creation timestamps. Each property-scoped table carries property_id. Use composite references such as (property_id, room_id) to prevent cross-property links. Add a matching unique key on each referenced parent.

| Records | Key fields and relationships |
|---|---|
| users, accounts, sessions, verification_tokens | Auth.js identities, session expiry and disabled_at |
| roles, permissions, role_permissions, memberships | One role per (user_id, property_id). Platform roles such as super_admin stay in user_roles |
| properties, floors, room_types, rooms | Property code unique, picked by next_property_code() when empty. Floor belongs to property. A trigger copies the floor's property_id to the room, and an index on (property_id, lower(unit)) keeps room numbers unique. Rent and the suggested deposit are exact amounts in the room currency. A null room rate or fee inherits the property default. Zero waives that charge. Lease terms take priority. Floor zero is created on first use. archived_at hides a record. Status and totals are calculated, never stored A property also holds address, contacts, default fees, due day, late fee, payment details and rules. A null late_fee_type follows the billing.penalty setting. property_files keeps private storage keys, with one cover and one payment QR code for each property. |
| tenants, tenant_documents | Saved `number` such as TN-2026-0001, full name, phone text, email, gender, birth date, emergency contact, private photo key, optional portal user. property_id places a tenant who has no contract yet |
| contracts, contract_tenants | Saved `number` such as RC-2026-0001, room, start, exclusive end, monthly rent, currency, due day, status and occupants. Its own electricity and water rates have a currency each; empty means the contract currency |
| room_status_history | Each change of a room's status: old, new, time and user. The app writes it through `recordRoomStatus`. It starts with the maintenance changes already in audit_logs. A reserved room that becomes occupied because its start date arrives is not a saved change, so it has no row |
| room_assignments | Who stayed in which room, from and to, with people and move-out notes. Status is active, transferred or ended. Triggers on contracts and contract_tenants keep it in step. A partial unique index allows one active row per room. Rows are never deleted |
| contract_occupants | Everyone living under a contract, with stay dates. A trigger adds a row for each contract_tenants insert. Rows are closed, not deleted |
| files | One row per file in object storage: private key, public key while published, type, size, organization and uploader. `pending` until the bytes are stored; `deleted` files are removed after 30 days. Used by login page pictures so far |
| contract_documents, email_logs | Signed copies by random storage key, with replaced versions kept, and every agreement email with its result |
| contract_fees, tenant_charges | Recurring monthly fees per contract, and one-off charges or discounts per period. Only approved charges bill; a billed charge links to its invoice |
| deposits, deposit_transactions | Money received per contract, and append-only rows that apply, refund, forfeit or void it in minor units. An applied row links its invoice and security_deposit payment. A correction links through reversal_of_id |
| meters, meter_readings, utility_rates | Room, utility, installed_on and removed_on, nonnegative decimal readings and effective tariff. A trigger copies the room property to each meter. Serials are unique per property. A replacement meter is a new row utility_rates.basis charges water by meter, person or room. A new price is a new dated row. |
| invoices, invoice_items | Contract, period (first of month, null for adjustments), number from document_numbers, issue and due dates, total_minor, applied exchange rate and date, snapshot. Items carry kind, amount_minor in the invoice currency and a source_key unique per invoice |
| payments, payment_allocations, receipts | Payment reference, invoice, applied amount and unique receipt per payment. The current payment service normalizes payments and allocation amounts to USD, including allocations against KHR invoices (`computeInvoiceOwedUsdCents` converts the invoice total before subtracting them). Money taken in the other currency also keeps received_minor, received_currency and exchange_rate. Do not interpret an allocation amount as the linked invoice's currency. |
| document_numbers | Prefix, digits and next number per organization and kind. A trigger adds the five rows with the organization. `next_document_number()` takes a number and locks its row until commit, so lock other rows first. Triggers number tenants and contracts. A number is unique within one organization |
| reversals | Original payment, affected allocations, amount, reason and timestamp |
| expenses, expense_categories | Property, category, paid date, amount and optional evidence |
| settings, exchange_rates, audit_logs | Property defaults, dated exchange rates per organization (null for the default) and immutable event metadata |
| maintenance_requests, notifications, outbox | Later repair work, recipient preferences and deduplicated delivery events |

## Integrity checks

- Use local DATE values for occupancy and billing periods. Exclude overlapping committed room intervals with a PostgreSQL range exclusion constraint in a reviewed migration. Adjacent stays may share a boundary.
- A unique index on (contract_id, period) allows one regular invoice per contract and month; adjustments leave period null. Preserve the original and issue linked adjustments for corrections.
- Lock affected invoices in stable order when allocating. Reject nonpositive amounts, overpayments and currency mismatches. Constrain provider transaction references and scoped request keys to be unique.
- Store money in BIGINT minor units and serialize as strings. Use NUMERIC for quantities and rates. Proposed rounding is half-up per line to the invoice currency’s minor unit.
- Index invoices by property, due date and status. Index readings by meter and time. Test migrations on seeded data, including an archived property.

## Organizations

An organization is one customer account. Every property belongs to exactly one organization through `properties.organization_id`. `organization_members` links users to organizations with an owner, admin or member role, and each organization has at most one owner. A property membership always implies organization membership; a trigger on `memberships` adds it.

The [organizations migration](../prisma/migrations/20261222000300_organizations/migration.sql) gives each existing property owner an organization with the ID `org-<user id>`, moves their properties into it and adds their staff as members. Seeds use the same ID for the default owner. The signed-in user works in the organization they own, otherwise the first they joined. New properties join that organization.

Settings, document numbers and RLS are still scoped by property or global. They move to the organization in later steps.

## Users

`users` records the last successful sign-in (`last_login_at`, and `last_login_ip` as `inet` for IPv4 or IPv6). It also holds `invited_at` (an invitation is pending while the password is empty), `pending_email` (waiting for confirmation) and an optional photo in private storage (`photo_key`, `photo_type`). One-time links reuse `verification_tokens` with `invite:`, `email:` and `reset:` identifiers, storing only a SHA-256 hash.

Admin Type comes from the roles table: Super Admin from `user_roles`, and the others from memberships on the organization's properties. A user's role applies to every property of the organization. A property added later does not grant existing managers or staff access automatically.

## Row-level security

The [RLS migration](../prisma/migrations/20261222000200_row_level_security/migration.sql) enables policies on properties, memberships, property files, floors, rooms, utility rates, meters, expenses, ledger entries, inventory items, asset items, tenants, contracts, invoices, deposits and payments. A login that does not own the tables sees and writes only rows for properties the user owns, belongs to, or reaches as super_admin. The user comes from `set_config('rhms.user_id', <users.id>, true)` in the same transaction. Without it, such a login sees no rows.

RLS is enabled but not forced, so the table owner still sees every row. The [gap migration](../prisma/migrations/20261231000900_row_security_gaps/migration.sql) extends the policies. When `DATABASE_APP_URL` is set, signed-in requests use that login (role `rhms_app`, created by [app-role.sql](../prisma/sql/app-role.sql)) and set `rhms.user_id` from the verified session. Public pages, sign-in, recovery and background jobs keep the owner login. Without `DATABASE_APP_URL` everything runs as the owner. See [Setup](setup.md#restricted-database-login). Set `RHMS_TEST_APP_ROLE=1` to run the database tests with the app under test on `rhms_app`.

## Balances

Invoice due equals issued charges plus signed adjustments minus applied payments plus reversed allocations. Deposit held equals the amount received minus applied, refunded, forfeited and voided transactions, net of reversals. Its status is derived, never stored. A security_deposit payment settles an invoice but is not cash collected. Reconcile currencies separately. Preserve the original exchange rate, source and timestamp on converted lines.
