# RHMS REST API v1

[Index](../AGENTS.md#document-index) · Related: [Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Testing](TESTING.md)

Prefix application endpoints with /api/v1. Auth.js owns /api/auth. Password recovery and reset are public, rate-limited endpoints. All three account operations below require the application origin. Verify session and property access for protected requests. IDs below are illustrative. Dates use YYYY-MM-DD. Monetary amounts use string minor units.

| Method | Path | Purpose |
|---|---|---|
| POST | /auth/forgot-password | Accept email and return 202 regardless of account eligibility |
| POST | /auth/reset-password | Consume token and set a 6–128 character password, revoking all sessions (204). Invalid or expired links return 400 |
| POST | /users/{id}/disable | Super administrator disables another account, revoking sessions and reset links. Repeated requests return 204 |
| GET, POST | /properties | List accessible properties or create one |
| GET, POST | /rooms | Filter inventory or create a room |
| GET, POST | /tenants | Search scoped tenants or register one |
| GET, PATCH, DELETE | /tenants/{id} | View, edit or archive |
| POST | /contracts | Validate occupancy and create a contract |
| POST | /contracts/{id}/deposits | Post a deposit entry |
| POST | /meters/{id}/readings | Record date, reading and evidence |
| GET | /billing/summary, /billing/contracts | Period totals and billable contracts with calculated charges. Query: period=YYYY-MM, optional propertyId |
| POST | /billing/preview | Calculate statements for chosen contracts without saving |
| POST | /billing/generate | Issue one regular invoice per contract and month. Each contract sends the previewed expectedTotalMinor; a moved amount is skipped as changed |
| GET | /billing/history | Recent billing runs within the caller's properties |
| POST | /billing/overdue/preview, /billing/overdue/apply | List overdue invoices and apply the approved penalty rule once per invoice and month. Apply returns 409 without an approved rule |
| GET, PATCH | /billing/automation | Read or change the automation schedule. Changing needs billing:configure |
| POST | /invoices/{id}/issue | Freeze charges and assign a number (planned; generated invoices are issued directly) |
| GET | /invoices/{id}/pdf | Download an authorized copy |
| POST | /payments | Record a payment and its allocations |
| POST | /payments/{id}/reversals | Correct a posted payment with a reason |
| GET | /receipts/{id}/pdf | Reprint a receipt |
| GET, POST | /expenses | List or record costs |
| GET | /reports/collections | Filter by property, currency and date range |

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
