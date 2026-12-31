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

Owner, manager and staff apply per property through memberships. Owners hold every permission. Managers hold all but billing:configure, properties:manage (create, archive and restore a property) and identity:read, which shows full ID numbers and logs each look. Staff hold properties:read, rooms:read, tenants:read, tenants:update and readings:record, so they see listed room prices but no invoices, rent totals or contract rent. Super Admin grants no property data by itself. The role grants live in [src/shared/constants/permissions.ts](../src/shared/constants/permissions.ts) and the seed mirrors them into role_permissions. Deny unassigned actions. Resolve current membership on the server for pages, exports, downloads, jobs and API requests. Verify every child record belongs to the allowed scope. Restrict identity-document viewing to explicitly authorized personnel.

## Controls to implement

- Use expiring sessions and single-use recovery tokens. Invalidate sessions after account disabling. Rate-limit sign-in and recovery. Use secure, HTTP-only cookies and check request origin on state changes.
- Staff hold payments:record to collect rent. Security deposits, move-in money and price changes also need contracts:manage, so staff cannot do them.
- Moving a tenant in or transferring them needs contracts:manage and payments:record in that property, checked on the server. Staff see Room Assignments without deposits or buttons.
- Each report lists the roles that may open it. A user sees only the properties where they hold one of those roles. The server checks this for the page, data, CSV and print.
- The three room reports are open to staff, as the owner asked. There, and only there, staff see total rent, current rent and the old and new rent of a transfer.
- Signed copies sit outside the web root under random names. The server checks the real file type and a 10 MB limit, and streams a file only after a contracts:read check in its property.
- Property photos and documents follow the same rules. Legal documents need properties:update. Rates, fees, bank details and the payment QR code need billing:configure, because tenants pay to them. Staff do not see billing details or owner contacts.
- Keep secrets out of client code and source control. Redact tokens, identity numbers, attachments and personal contact data from logs.
- Store documents privately. Validate size and content, assign opaque storage keys and issue short-lived downloads after authorization. Record sensitive access.
- Confirm provider reference, beneficiary, currency, amount and final status through the approved provider before crediting KHQR. Reject replayed or mismatched events.
- Encrypt daily backups and restrict restore access. Restore into an isolated environment with outgoing integrations disabled. Check row counts, balances, attachments and sample receipts before any cutover.

## Database row-level security

Phase 1 adds PostgreSQL policies scoped by property. See [Database](DATABASE.md#row-level-security). They take effect only for a login that does not own the tables and that sets `rhms.user_id`. Any session can set that value, so grant the restricted login only to the application. Until phase 2, application checks remain the enforced boundary.

## User administration

Only Super Admins and organization owners open Administration > Users. The server enforces every rule. Users cannot deactivate themselves or change their own role. Only a Super Admin manages another Super Admin or the organization's account holder. A Super Admin sees every account and its business names, and may edit or deactivate it. They cannot change the role of an account outside their own organization, because roles are given in that organization. This shows accounts only, not another business's rental records. Owners see only the members of their own organization. The last active Super Admin cannot be removed, and the check runs under a lock on all Super Admins. Administrators never set passwords: users set their own from a 48-hour invitation. A changed email takes effect only after the new address confirms it. Links are stored as hashes, work once and appear only in email, or once on screen when SMTP is not set up. Deactivation ends sessions and voids links but keeps all records; there is no delete. Every change is written to the activity log.

## Sign-up

Signing up never asks for a password: the emailed link sets it, so nobody can prepare an account with another person's address. The response is the same for every address. Limits are 3 emails an hour per address, 10 requests an hour per IP address and 60 a minute in total. A new account belongs to no organization and holds no permissions. Becoming an owner creates a separate, empty organization and gives no access to any other.

## Login page

One sign-in page serves every organization, so only a Super Admin or the installation's owner may change it; other property owners get 403. Uploads go to object storage under random names, and their type is read from the content. SVG is refused because it can hold scripts. The original stays under private/. A copy is under public/ only while an enabled slide or logo uses it, though browsers may keep showing one they saved. An external picture address must be https, and that site sees each visitor's IP address. Changes are written to the activity log.

Google and Apple sign-in never create accounts; people sign up or are invited first. The first sign-in connects an active, verified user with the same email address, and later ones use the provider's account ID. A Google address counts only for Gmail and Workspace domains, where Google confirms who owns it.

Sessions last 8 hours, or 30 days with Remember me. The session row in the database holds the expiry, so sign-out, password resets and deactivation end both kinds at once.

## Object storage

One MinIO bucket holds two folders. Anyone can read `public/` by exact address but cannot list it. `private/` is reached only through the API, after a permission check. The `files` table, not the folder, decides who may open a file.

Room photos are also in STORAGE_DIR, under `rooms/`. The API checks rooms:read and that the room still uses the photo, and reads the type from the file. Removing a photo, or deleting an unused room, removes the file.

Do not move agreements, room photos or tenant photos there until MinIO has HTTPS and an access key limited to this one bucket. They remain in STORAGE_DIR.

## Incident checklist

Restrict affected access, preserve audit evidence, identify impacted properties, rotate exposed credentials and reconcile affected records. Document the timeline, recovery checks and follow-up owner. Confirm retention and deletion policies before collecting live identity documents.

## Tenant photos

Photos are kept in STORAGE_DIR outside the web root and served only to users with tenants:read in the tenant's property. The type is read from the file, JPG or PNG up to 2 MB. Staff do not see the birth date of a tenant with a contract. They do see it for a tenant without a room.
