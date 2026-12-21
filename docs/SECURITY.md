# RHMS access and data protection

[Index](../AGENTS.md#document-index) · Related: [API](API.md) · [Database](DATABASE.md) · [Rules](RULES.md) · [Testing](TESTING.md)

## Proposed access matrix

| Role | Scope | Allowed work |
|---|---|---|
| Super Admin | Platform | Account administration and audited support access |
| Owner | Owned properties | Membership, settings, financial corrections and reports |
| Manager | Assigned properties | Rooms, leases, billing and authorized reports |
| Staff | Assigned properties and explicit grants | Readings, tenant intake and permitted collections |
| Tenant | Own linked records | Personal documents, receipts and repair requests |

Owner, manager and staff apply per property through memberships. Owners hold every permission. Managers hold all but billing:configure. Staff hold rooms:read, tenants:read and tenants:update, so they see no invoices or billing totals. Super Admin grants no property data by itself. The role grants live in [src/shared/constants/permissions.ts](../src/shared/constants/permissions.ts) and the seed mirrors them into role_permissions. Deny unassigned actions. Resolve current membership on the server for pages, exports, downloads, jobs and API requests. Verify every child record belongs to the allowed scope. Restrict identity-document viewing to explicitly authorized personnel.

## Controls to implement

- Use expiring sessions and single-use recovery tokens. Invalidate sessions after account disabling. Rate-limit sign-in and recovery. Use secure, HTTP-only cookies and check request origin on state changes.
- Keep secrets out of client code and source control. Redact tokens, identity numbers, attachments and personal contact data from logs.
- Store documents privately. Validate size and content, assign opaque storage keys and issue short-lived downloads after authorization. Record sensitive access.
- Confirm provider reference, beneficiary, currency, amount and final status through the approved provider before crediting KHQR. Reject replayed or mismatched events.
- Encrypt daily backups and restrict restore access. Restore into an isolated environment with outgoing integrations disabled. Check row counts, balances, attachments and sample receipts before any cutover.

## Incident checklist

Restrict affected access, preserve audit evidence, identify impacted properties, rotate exposed credentials and reconcile affected records. Document the timeline, recovery checks and follow-up owner. Confirm retention and deletion policies before collecting live identity documents.
