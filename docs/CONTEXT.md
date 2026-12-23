# RHMS context budget

[Index](../AGENTS.md#document-index) · Related: [Handoff](HANDOFF.md) · [Tasks](TASKS.md) · [Constraints](CONSTRAINTS.md) · [Guardrails](GUARDRAIL.md)

How a coding agent keeps a long session accurate, and the decisions it must carry forward. Check usage with `/context`.

## Budget

| Context used | What to do |
|---|---|
| Up to 60% | Work normally. Read only the documents and file sections the request touches. |
| 60% (soft limit) | Summarize resolved discussions, old tool output and finished file reads. Stop printing raw logs; filter them first. |
| 80% (hard limit) | Start no new sub-tasks. Bring the current edit to a safe state, update [HANDOFF.md](HANDOFF.md) and any verified items in [TASKS.md](TASKS.md), then compact or open a fresh session. |

An agent may be unable to see its exact usage or run `/compact` itself. It then updates the handoff and asks the user to run it.

## What to keep

- **Always keep:** the rules in [AGENTS.md](../AGENTS.md), [CONSTRAINTS.md](CONSTRAINTS.md) and [GUARDRAIL.md](GUARDRAIL.md), the state in [HANDOFF.md](HANDOFF.md) and [TASKS.md](TASKS.md), exact error messages still being worked on, active decisions and anything the user asked for or ruled out. Reread a file if its content was lost.
- **Safe to drop:** terminal logs once the cause is known, verified diffs and abandoned approaches. Keep one line on why an approach failed so it is not tried again.

## Key decisions

- Use pnpm only. Never add an npm, Yarn or Bun lockfile.
- Self-host PostgreSQL and MinIO. Do not replace them with managed third-party services.
- Use snake_case for database columns. Prisma maps them to camelCase fields with `@map`.

### Inventory

- Keep quantity-based stock and tracked assets in separate forms. [Inventory settings](../src/frontend/features/inventory/InventorySettings.tsx) uses the same personal form manager as Properties and Rooms. Stock and asset templates are independent. Required fields stay visible.
- Use **Settings → Inventory settings → Field options** to manage storage locations, preferred suppliers, categories, subcategories, units and brands. The stock form also has a **Manage field options** shortcut. Choose a property and field, edit the suggestions and save. For subcategories, choose the parent category first.
- Templates are personal. Field options are shared by inventory managers for the selected property. Changing suggestions leaves existing records, balances and movement history unchanged.
- Store field options in the existing settings table under `inventory-choices:<propertyId>`. The [API](API.md#inventory-movements) requires `inventory:manage` for that property and rejects stale versions. Demo mode uses session storage. See the [handoff](HANDOFF.md#next-steps) for pending database and property isolation checks.
- Asset categories are separate from stock categories and stored as text. Each property edits its own list, and existing assets keep their saved category.
- Tracking modes, conditions and tracking statuses use fixed codes. A property chooses which ones new assets offer, and the first is the default. `LOST` and `DISPOSED` cannot be the default.
- Opening quantity defaults to zero. A positive quantity requires a unit cost. Show or hide the two inputs together. Record opening stock without a purchase expense. See [Inventory movements](API.md#inventory-movements).
- The current implementation transfers the entire balance within one property and returns an entire room usage once at its original cost. Partial movements would require separate design and tests.

### Document numbering

- Each organization counts its own tenant, contract, invoice, payment and receipt numbers in `document_numbers`. Only the organization owner can change the prefix, digits and next number, under **Settings → Document numbering**.
- Issued numbers never change, and the next number only moves forward. A number is unique within one organization, so two organizations can both have `INV-202612-00001`.
- Database triggers number tenants and contracts. The billing and payment code calls `nextNumber()` for the rest. The counter row stays locked until commit, so lock other rows first and take numbers in the order tenant, contract, invoice, payment, receipt.
- A tenant with no property has no number until they join a property or get a first contract.

## Unresolved

**snake_case for backend files and JSON payloads.** This was proposed on 2026-12-23, but the code does the opposite. Backend files are named like `contract.repository.ts`, and JSON uses camelCase keys such as `propertyId`. Switching the JSON would change the API, the frontend and the tests together. Follow the existing style until the owner decides.
