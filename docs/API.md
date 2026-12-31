# RHMS REST API v1

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Testing](TESTING.md)

Express 5 serves the API. Next.js forwards requests from the application origin. Register routes in `src/backend/server/routes.ts` relative to the `/api` mount. For example, `router.get("/v1/tenants", adapt(listTenants))` serves `GET /api/v1/tenants`. The unversioned `GET /api/health` returns `{"status":"ok"}` without checking the database.

## Property form templates

`GET /api/property-forms` returns the current owner's `{version, forms, sample}`. Each template has an ID (UUID or `standard`), name, enabled flag and list of hidden optional workbook keys. `PATCH /api/property-forms` replaces the collection with `{version, forms}`. Only users with properties:manage may access their own collection. A stale version returns 409. Invalid or required hidden fields return 400. Template changes have no effect on property data, Excel mappings or access permissions.

`GET` and `PATCH /api/room-forms` work the same way for room form templates. They require rooms:create. Hidden keys must be optional Add room fields; the nine core fields always show.

## User administration

Super Admins and organization owners manage users under Administration > Users. Every other caller gets 403, and a signed-out caller gets 401. Responses never contain password hashes or tokens. The only link a response carries is the one-time link returned when email is not set up.

| Method | Path | Purpose |
|---|---|---|
| GET | /v1/users | One page of visible users. Query: `q` (name or email), `role` (super_admin, owner, manager, staff), `status` (active, inactive), `login` (today, 7d, 30d, never), `sort` (name, role, status, lastLogin), `dir`, `page`, `size` (10, 25, 50). Invalid values fall back to the defaults. Returns `{rows, total, page, size, empty, roles, me}` |
| POST | /v1/users | Create a user and send a 48-hour invitation. Body `{name, email, role, phone}` as JSON, or multipart with that JSON in `data` and an optional `photo` (JPG or PNG, 2 MB). A used email returns 409. Returns `{id, delivery}` |
| GET, PATCH | /v1/users/{id} | Details with the 15 latest activity entries, or edit. A changed email takes effect once the new address confirms it. `removePhoto: true` drops the photo |
| GET | /v1/users/{id}/photo | The user's photo |
| POST | /v1/users/{id}/deactivate, /v1/users/{id}/activate | Deactivating ends all sessions and voids all links; records are kept. 204 |
| POST | /v1/users/{id}/invitation | Resend a pending invitation. An accepted one returns 409 |
| POST | /v1/users/{id}/password-reset | Send a one-hour reset link to an active user who has a password |
| POST | /v1/auth/accept-invitation | Public. `{token, password}` sets the invited user's password. An invalid, used or expired link returns 400 |
| POST | /v1/auth/confirm-email | Public. `{token}` confirms a changed email |

`delivery` is `{sent: "email"}`, `{sent: "link", link}` when SMTP is not set up, or `{sent: "failed"}`. Edits that send nothing return `delivery: null`. Server rules: nobody deactivates themselves or changes their own role. Only a Super Admin creates, edits or deactivates a Super Admin or the organization's account holder. A Super Admin's list includes every account. Each row names its `businesses`, `role` is null for an account without one, and `roleFixed: true` marks accounts outside the administrator's organization; changing that role returns 403. Super Admins can also filter with `role=none` and `business` (an organization ID or `none`), and the list's `businesses` holds the choices. For owners, the list's `businesses` is null, each row's is empty and the `business` filter is ignored. The last active Super Admin cannot be deactivated or demoted (409). Each user gets 3 emails an hour, and each administrator 30 (429).

## Sign-up

| Method | Path | Purpose |
|---|---|---|
| POST | /v1/auth/register | Public. `{name, email, phone}`. Always returns 202 for valid input, whether or not the address has an account. The emailed link lasts 48 hours and is accepted by /v1/auth/accept-invitation. 403 without SMTP, 429 over the limits |
| POST | /v1/organizations | Signed in. `{name}` opens the caller's own organization and makes them its owner. 409 if they already own one |
| GET, PUT | /v1/document-numbers | Organization owner. `{numbers: [{kind, prefix, digits, next}]}` with all five kinds. In PUT, a null `next` keeps the current one; a lower one returns 409 |

## Login page

| Method | Path | Purpose |
|---|---|---|
| GET | /v1/login-page | Public. The published settings with enabled slides only, uploaded pictures as object storage addresses, and `providers`, which tells whether Google, Apple and GitHub have credentials. Returns the defaults when nothing is stored or the database is unavailable |
| GET, PUT | /v1/login-page/settings | Administrators. The full settings. PUT publishes them and needs the current `version`; an outdated one returns 409 |
| POST | /v1/login-page/images | Administrators. The body is one JPG, PNG or WebP picture up to 5 MB. Returns `{image}`, the address to put in the settings. Other content returns 415 |
| GET | /v1/login-page/images/{id} | Administrators. The original picture, for the editor. Visitors get the address of the published copy from /v1/login-page |

Fields and limits are in [login-page.schema.ts](../src/shared/schemas/login-page.schema.ts). `showOn` puts a slide on Sign in, Sign up or both; each page needs at least one. Each save removes uploads that are unused and older than a day; they can be recovered for 30 days.

## Property settings

The settings endpoints use the unversioned paths below. The existing `/api/v1/properties` routes continue to accept the full legacy profile.

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/properties` | List readable properties. Use `?archived=1` for the archive. |
| POST | `/api/properties` | Create from the 42 settings fields. Omit the code for automatic numbering. |
| GET | `/api/properties/:id` | Read the settings, ID and version. Access controls apply to owner and billing fields. |
| PATCH | `/api/properties/:id` | Send the complete settings and version, excluding the ID. Preserve unrelated profile fields. |
| DELETE | `/api/properties/:id` | Soft-delete an archived property with no rooms or meters. |
| GET | `/api/properties/template` | Download the [three-sheet workbook](templates/RHMS-Property-v4.xlsx). |
| GET | `/api/properties/:id/export` | Stream one property workbook with contact and billing read permission. |
| POST | `/api/properties/import` | Send an XLSX file in multipart field `file` (2 MB maximum). Match by code within the owner's scope. Return 201 for creation, 200 for an update, 409 for reserved codes or concurrent edits, or 422 with `errors[]` containing Mapping row, cell, key and message. |

Use nested `billing` and boolean `amenities` objects. Send phone and bank identifiers as strings. Prefer decimal strings for fees and rates. Form options and required fields are defined in [property-settings.ts](../src/shared/schemas/property-settings.ts). Workbook options are checked against the server's enums. Uploaded lists cannot introduce new values.

## Dashboard reads

The following GET endpoints use `/api/v1` and return private, non-cacheable responses. Express checks authentication before parsing protected queries outside demo mode. The viewer endpoint returns a null session and profile for signed-out visitors outside demo mode.

| Path | Purpose |
|---|---|
| `/viewer` | Demo flag, current session, profile and notifications |
| `/dashboard` | Scoped rentals and dashboard totals |
| `/rentals` | Rental rows for the staff screens, empty for an account without readable properties |
| `/room-options` | Room creation options, optionally restricted by `propertyId` |
| `/tenant-profile` | Readable profile or null for the supplied `roomId` |
| `/unassigned-tenants` | Tenants without a contract in permitted properties |
| `/tenant-registration` | Registration options and optional unassigned `tenant` |
| `/property-list` | Scoped list and form export records, optionally `archived=1`. Each list row includes `canEdit` and `canArchive` for the current membership, as in GET `/properties`. |
| `/inventory-view` | Inventory filters, stock, assets and room options |
| `/billing-view` | Billing data for `period` and optional `propertyId` |

`/dashboard` returns synthetic finance only in explicit demo mode. Otherwise it authenticates the caller and starts due contract renewals before reading dashboard data. Each panel uses its own membership permission scope; empty scopes return empty data and database errors propagate rather than falling back to samples.

Dashboard finance currently reports **USD only** (`financial.currency = "USD"`), not an all-currency portfolio total. It includes issued/paid USD invoices through today's Phnom Penh calendar date. Payment allocations are normalized USD amounts by the payment service, including when cash was received in KHR; this report does not convert KHR invoices or accept a reporting-currency parameter. Collections include only paid, invoice-applied USD payments against those USD invoices, excluding security-deposit applications and unallocated cash. Outstanding balances subtract paid allocations (including deposit applications); voided/refunded payments do not settle invoices. The monthly chart groups invoices by issue date and collections by local payment month, with `createdAt` as the fallback for a null `paidAt`. Totals are not limited by the ten-row lists.

Occupancy counts active contracts from their inclusive start date until actual closure, even after scheduled expiry. A contract that expires at renewal includes its last day (January 31 for a February 1 renewal). Actual move-out, termination and transfer dates are exclusive. Room creation and archive timestamps bound the inventory at each local month-end (or now for the current month).

## Resource endpoints

Prefix application endpoints with /api/v1. Auth.js owns /api/auth. Password recovery and reset are public, rate-limited endpoints. All three account operations below require the application origin. Verify session and property access for protected requests. IDs below are illustrative. Dates use YYYY-MM-DD. Monetary amounts use string minor units.

| Method | Path | Purpose |
|---|---|---|
| POST | /auth/forgot-password | Accept email and return 202 regardless of account eligibility |
| POST | /auth/reset-password | Consume token and set a 6–128 character password, revoking all sessions (204). Invalid or expired links return 400 |
| POST | /users/{id}/disable | Super administrator disables another account, revoking sessions and reset links. Repeated requests return 204 |
| GET, POST | /properties | List accessible properties with room counts (archived=1 for archived ones), or create one |
| GET, PATCH | /properties/{id} | Property, totals by currency and a page of rooms (q, status, page), or edit it. A stale version, used code or removed floor with rooms returns 409 billing holds rates, fees and payment details; null keeps them, and sending it needs billing:configure |
| POST | /properties/{id}/archive, /properties/{id}/restore | Hide or show a property. An active or upcoming contract returns 409 |
| POST | /properties/{id}/files | Upload a photo or document (multipart: file, kind, title, expiresOn). A new cover or payment_qr replaces the old one |
| GET, DELETE | /properties/{id}/files/{fileId} | Open or delete a file. A legal document without properties:update returns 404 |
| GET, POST | /rooms | List rooms with property, floor, type, cover and status, or add one. Room and meter numbers must be unique within the property (409). New rooms accept available or maintenance. Future signed move-ins appear as reserved. See [room input](../src/shared/schemas/room.schema.ts) for decimal strings and newline-separated gallery URLs |
| GET | /rooms/{id} | Room profile with deposit, physical details, photo links, overrides, current meters, latest readings, status and tenant |
| PATCH | /rooms/{id} | Edit a room; needs rooms:create. Send the `version` from GET. Optional fields left out keep their value. The property cannot change, and a saved meter number can be corrected but not cleared. A stale version, a used number, or a currency or maintenance change during a contract returns 409 |
| GET | /rooms/{id}/photos/{name} | An uploaded room photo; needs rooms:read. POST /rooms and PATCH /rooms/{id} take photos as multipart/form-data: the room JSON in `data`, one `cover` and up to 20 `gallery` files. JPG or PNG, 2 MB each and 9 MB together |
| DELETE | /rooms/{id} | Delete a room; needs rooms:create. An open contract or equipment in the room returns 409. Past records keep the room hidden with `archived_at`; an unused room is removed with its meters |
| PATCH | /rooms/{id}/maintenance | Start or end maintenance. A room with a contract returns 409 |
| GET, POST | /tenants | Search scoped tenants or register one |
| POST | /tenants/register | Save a person without a room, or a move-in at once: tenant, contract, opening readings, monthly charges, deposit and advance. Money or changed terms also need payments:record. Resending the same requestKey returns the first result |
| GET | /tenants/photos/{tenantId} | Get a tenant photo. Needs tenants:read in their property |
| PATCH | /tenants/{id}/profile | Edit name, phone, email, birth date and ID number. Identity also needs contracts:manage. A stale version returns 409 |
| GET, PATCH, DELETE | /tenants/{id} | View, edit or archive |
| GET | /contracts, /contracts/{id} | List contracts (q, state, page, limit), or one with occupants, files, deposit and unpaid invoices. ID numbers are masked |
| PATCH | /contracts/{id}, /contracts/{id}/capacity | Change terms for months not billed yet, or the room limit. Optional `currencies` gives the currency of each fee and rate; one left out is in the contract currency. A stale version returns 409 |
| POST | /contracts/{id}/renew | Create the contract that follows. Overlapping dates return 409 |
| POST, PATCH | /contracts/{id}/occupants, /{occupantId}, /{occupantId}/move-out, /{occupantId}/reveal-id | Add, edit or close a stay, or show one full ID number. A full room returns 409 |
| GET, POST | /contracts/{id}/invoices | Preview or create one month's invoice. A billed month returns 409 |
| POST | /contracts/{id}/deposit | Settle the whole held deposit: apply, refund, forfeit or split |
| POST | /contracts/{id}/checkout/preview, /contracts/{id}/checkout | Work out a move-out without saving, then confirm the same totals. Optional `notes` and `roomAfter` (available or maintenance) |
| POST, GET | /contracts/{id}/documents, /{documentId} | Upload a signed copy (multipart: file, requestKey), or stream one after an access check |
| GET, POST | /room-assignments | One property's rooms, stays, recent history and waiting tenants, or move a tenant in. Moving in needs contracts:manage and payments:record. A taken room returns ROOM_OCCUPIED, one under repair ROOM_MAINTENANCE and too many people ROOM_TOO_SMALL, all 409 |
| GET | /room-assignments/history | Move-ins, transfers and move-outs (propertyId, action, q, from, to, page) |
| POST | /room-assignments/{id}/transfer/preview, /room-assignments/{id}/transfer | Work out a transfer without saving, then confirm the same amounts. Resending a requestKey returns the first result |
| GET, POST | /contracts/{id}/agreement, /contracts/{id}/email | Agreement PDF, or email it to the tenant's saved address |
| GET, PATCH | /contracts/terms | Agreement terms in Khmer and English |
| GET, POST | /deposits | List deposits with totals (q, status, page, limit), or record one for an active contract |
| GET | /deposits/contracts, /deposits/{id} | Contracts to choose from, or one deposit with its history and payable invoices |
| POST | /deposits/{id}/apply, /refund, /forfeit, /void | Settle part of a deposit, or cancel one recorded by mistake. Over the remaining or invoice balance returns 409. An invoice of another contract returns 404 |
| POST | /deposits/{id}/transactions/{transactionId}/reverse | Undo one settlement in full with a reason |
| GET, PUT | /meter-readings | A month's rooms with previous and current numbers, or save several at once. Query: period=YYYY-MM, optional propertyId. Each entry reports its own outcome, such as lower or billed. Needs readings:record; prices also need invoices:read |
| POST | /meters/{id}/replacement | Close a meter at its final number and start a new one |
| GET, PUT | /exchange-rate | The organization's riel rate for one dollar and its history, or set it from a date. Owner only |
| PUT | /viewer/locale | Save the signed-in user's language |
| GET | /invoices, /invoices/{id} | List invoices (q, period, status, propertyId), or one with lines, readings and payments |
| POST | /invoices/{id}/payments | Pay in USD, KHR or both at the invoice's saved rate. Over the amount due returns 409. A repeated requestKey returns the first result |
| GET | /billing/summary, /billing/contracts | Period totals and billable contracts with calculated charges. Query: period=YYYY-MM, optional propertyId |
| POST | /billing/preview | Calculate statements for chosen contracts without saving |
| POST | /billing/generate | Issue one regular invoice per contract and month. Each contract sends the previewed expectedTotalMinor; a moved amount is skipped as changed |
| GET | /billing/results/{id}/csv | Generated invoices only, in batch order. Use the batchId returned by generation. Requires the generating user and current generation access to every invoice. Optional locale=en or km. |
| GET | /billing/history | Recent billing runs within the caller's properties |
| POST | /billing/overdue/preview, /billing/overdue/apply | List overdue invoices and apply the approved penalty rule once per invoice and month. Apply returns 409 without an approved rule A property's own late fee is charged once per invoice. The preview returns the rule for each property |
| GET, PATCH | /billing/automation | Read or change the automation schedule. Changing needs billing:configure |
| POST | /invoices/{id}/issue | Freeze charges and assign a number (planned; generated invoices are issued directly) |
| GET | /invoice-settings | Properties where the actor has `billing:configure` |
| GET, PATCH | /invoice-settings/{propertyId} | Versioned catalog of 1–15 templates. One default per populated purpose. Conflicting revisions return 409. Demo cannot save. |
| POST | /invoice-settings/{propertyId}/preview | Authorized `{template, format}` blank template with configured branding and payment instructions; `html` returns `{html}`, `pdf` returns an inline A4 PDF. No invoice is created. |
| GET | /invoices/{id}/pdf | Authorized PDF in the tenant's language; `disposition=inline` previews instead of downloading |
| GET | /billing/contracts/{id}/pdf | Preview or download an unissued draft with `period=YYYY-MM` and `expectedTotalMinor`; requires invoice read access. Returns conflict on incomplete, changed-total or already billed calculations. Optional `disposition=inline` or `attachment` (default). |
| POST | /payments | Record a payment and its allocations |
| POST | /payments/{id}/reversals | Correct a posted payment with a reason |
| GET | /receipts/{id}/pdf | Reprint a receipt |
| GET, POST | /expenses | List or record costs |
| GET | /reports | Reports the user's role may open, and whether each is built |
| GET | /reports/{key}, /reports/{key}/csv | One page of a report with totals over all rows, or every row as CSV. Takes that report's filters plus sort, dir and page. No permission returns 403, a report not built yet 404 and a wrong filter 400 |
| GET | /reports/{key}/access | Permission check used before the page is sent |

## Partial payment

Send POST /api/v1/payments with Idempotency-Key set to a unique client-generated value. Reuse it for retries of the identical request.

```json
{
  "propertyId": "property-a",
  "currency": "KHR",
  "amountMinor": "200000",
  "method": "cash",
  "allocations": [{"invoiceId": "inv-1", "amountMinor": "200000"}]
}
```

Return 201 on creation. A matching retry returns the saved result. Reject changed content under the same key with 409.

```json
{"success":true,"data":{"paymentId":"pay-1","receiptId":"rec-1","remainingMinor":"374000","currency":"KHR"}}
```

## Errors and pagination

Use 401 for missing authentication, 403 for denied actions (including a permission the caller holds in no property), 404 for absent or out-of-scope records such as another property’s tenant, 409 for conflicting state and 422 for invalid fields. Translate stable codes in the UI.

```json
{"success":false,"error":{"code":"ALLOCATION_EXCEEDS_BALANCE","field":"allocations"}}
```

Accept propertyId, cursor and limit on collection reads. Default to 25 rows and cap at 100. Return data and nextCursor using a stable ordering with ID as the tie-breaker.

## Inventory movements

POST `/api/v1/inventory` accepts openingQuantity (defaults to zero) and openingUnitCost (required for a positive quantity). Opening balances create no expense. POST `/api/v1/inventory/:id/transfers` moves the full balance within the property using from, to and requestKey. POST `/api/v1/inventory/:id/movements/:movementId/return` restores a room usage once at its original cost using reason and requestKey.

GET and PATCH `/api/stock-forms` and `/api/asset-forms` use the room template contract with independent personal catalogs. Both require inventory:manage. Creating assets still requires properties:update. Opening quantity and unit cost share one visibility setting.

GET `/api/v1/inventory-options` returns managed properties, categories, supplier and location suggestions, and permitted asset destinations for the inventory settings page.

GET and PATCH `/api/v1/inventory-options/:id` read and update suggested input values for one active property. Both require inventory:manage on that property. Send `{version, field, values}` and include `category` for subcategories. Stale writes return 409. The server audits the changed field without recording its values. Existing records and balances stay unchanged.

Use `field: "assetCategories"` for 1–200 unique names of up to 80 characters. The six built-in codes remain the default until the first edit. Asset creation and category changes require a current option for that property. Updates can retain a previously saved category. Rooms still reference active room IDs.

For `trackingModes`, `conditions` and `trackingStatuses`, send a nonempty list of distinct built-in codes. The first code sets the new asset form default. Neither `LOST` nor `DISPOSED` can be first. New assets must use enabled options. A lost asset always becomes disposed, even when manual disposal is hidden. Existing records and transfers keep their lifecycle rules.
